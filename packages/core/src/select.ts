import EventEmitter from 'events';
import { defaults, stateDefaults } from './defaults';
import {
  Options,
  Option,
  Props,
  State,
  CommonProps,
  Value,
  SelectOption,
  FilterOptionOption,
  Group,
  SelectOptionOrGroup,
  SelectOptionsOrGroups,
  InputActionMeta,
  SetValueAction,
  ActionMeta,
  ChangeValue,
  FocusDirection,
  FormatOptionLabelContext,
  OptionsOrGroups,
  MenuState,
  CoercedMenuPlacement,
  OptionalProps,
} from './types';
import {
  debounce,
  cleanValue,
  notNullish,
  scrollIntoView,
  Throttler,
} from './utils';
import { getMenuPlacement, scrollToMenu } from './utils/menuPlacement';
import ValueDrag from './valueDrag';

let instanceId = 0;

function filterOption(
  props: Props,
  option: FilterOptionOption,
  input: string
): boolean {
  return props.filterOption ? props.filterOption(option, input) : true;
}

function shouldHideSelectedOption(props: Props): boolean {
  const { hideSelectedOptions, multiple } = props;
  if (hideSelectedOptions === undefined) return multiple;
  return hideSelectedOptions;
}

function getGroupLabel(props: Props, group: Group): string {
  return props.getGroupLabel(group);
}

function getOptionLabel(props: Props, option: Option): string {
  return props.getOptionLabel(option);
}

function getOptionValue(props: Props, option: Option): string {
  return props.getOptionValue(option);
}

function isOptionDisabled(props: Props, option: Option, value: Value): boolean {
  return typeof props.isOptionDisabled === 'function'
    ? props.isOptionDisabled(option, value)
    : !!option.disabled;
}

function isOptionSelected(props: Props, option: Option, value: Value): boolean {
  if (value.indexOf(option) > -1) return true;
  if (typeof props.isOptionSelected === 'function') {
    return props.isOptionSelected(option, value);
  }

  const candidate = getOptionValue(props, option);
  return value.some((i) => getOptionValue(props, i) === candidate);
}

function isFocusable(
  props: Props,
  state: State,
  option: SelectOption
): boolean {
  const { async } = props;
  const { inputValue = '' } = state;
  const { data, selected, label, value } = option;

  if (async) {
    return !selected || (selected && !shouldHideSelectedOption(props));
  }

  return (
    (!selected || (selected && !shouldHideSelectedOption(props))) &&
    filterOption(props, { label, value, data }, inputValue)
  );
}

function toSelectOption(
  props: Props,
  option: Option,
  value: Value,
  index: number
): SelectOption {
  return {
    type: 'option',
    data: option,
    value: getOptionValue(props, option),
    label: getOptionLabel(props, option),
    disabled: isOptionDisabled(props, option, value),
    selected: isOptionSelected(props, option, value),
    index,
  };
}

function buildSelectOptions(
  props: Props,
  state: State,
  value: Value
): SelectOptionsOrGroups {
  const { isLoading, inputValue } = state;
  const {
    async,
    creatable,
    defaultOptions,
    allowCreateWhileLoading,
    createOptionPosition,
    formatCreateLabel,
    isValidNewOption,
    getNewOptionData,
    getOptionValue,
    getOptionLabel,
  } = props;

  let options = [...state.options];
  if (async && !inputValue.length && Array.isArray(defaultOptions)) {
    options = [...defaultOptions];
  }

  if (creatable && (!isLoading || (isLoading && allowCreateWhileLoading))) {
    if (
      isValidNewOption(inputValue, cleanValue(value), options, {
        getOptionValue,
        getOptionLabel,
      })
    ) {
      const newOption = getNewOptionData(
        inputValue,
        formatCreateLabel(inputValue)
      );
      options =
        createOptionPosition === 'first'
          ? [newOption, ...options]
          : [...options, newOption];
    }
  }

  return options
    .map((item: Option | Group, index) => {
      if ('options' in item) {
        const options = item.options
          .map((option: Option, optionIndex: number) => {
            return toSelectOption(props, option, value, optionIndex);
          })
          .filter((selectOption: SelectOption) =>
            isFocusable(props, state, selectOption)
          );

        return options.length > 0
          ? {
              type: 'group' as const,
              data: item as Group,
              options,
              index,
            }
          : undefined;
      }

      const selectOption = toSelectOption(props, item, value, index);

      return isFocusable(props, state, selectOption) ? selectOption : undefined;
    })
    .filter(notNullish);
}

function buildFocusableOptionsFromSelectOptions(
  options: readonly SelectOptionOrGroup[]
): Options {
  return options.reduce(
    (optionsAccumulator: Option[], item: Option | Group) => {
      if (item.type === 'group') {
        optionsAccumulator.push(
          ...item.options.map((option: Option) => option.data)
        );
      } else {
        optionsAccumulator.push(item.data);
      }
      return optionsAccumulator;
    },
    []
  );
}

function buildFocusableOptions(
  props: Props,
  state: State,
  value: Value
): Options {
  return buildFocusableOptionsFromSelectOptions(
    buildSelectOptions(props, state, value)
  );
}

class Select extends EventEmitter {
  props: Props;
  valueDrag = new ValueDrag(this);

  abortController: AbortController | null = null;
  instancePrefix: string = '';
  isComposing: boolean = false;
  initialTouchX: number = 0;
  initialTouchY: number = 0;
  userIsDragging: boolean = false;
  openAfterFocus: boolean = false;
  scrollToFocusedOptionOnUpdate: boolean = false;
  blockOptionHover: boolean = false;
  asyncInputChange: Throttler<[inputValue: string]> | null = null;
  asyncCache: { [name: string]: OptionsOrGroups } = {};

  private disposed = false;

  protected _state: State;

  get state(): State {
    return Object.seal(this._state);
  }

  // Refs

  controlRef: HTMLDivElement | null = null;
  setControlRef = (ref: HTMLDivElement) => {
    this.controlRef = ref;
  };

  menuListRef: HTMLDivElement | null = null;
  setMenuListRef = (ref: HTMLDivElement) => {
    this.menuListRef = ref;
  };

  inputRef: HTMLInputElement | null = null;
  setInputRef = (ref: HTMLInputElement) => {
    this.inputRef = ref;
  };

  focusedOptionRef: HTMLDivElement | null = null;
  setFocusedOptionRef = (ref: HTMLDivElement) => {
    this.focusedOptionRef = ref;

    if (
      this.menuListRef &&
      this.focusedOptionRef &&
      this.scrollToFocusedOptionOnUpdate
    ) {
      scrollIntoView(this.menuListRef, this.focusedOptionRef);
      this.scrollToFocusedOptionOnUpdate = false;
    }
  };

  constructor(props: OptionalProps = {}) {
    super();

    this.props = {
      ...defaults,
      ...props,
      loadOptions: props.loadOptions || defaults.loadOptions,
      asyncOptions: { ...defaults.asyncOptions, ...props.asyncOptions },
    } as Props;

    const value = cleanValue(this.props.value);

    this._state = {
      ...stateDefaults,
      ...{
        options: this.props.options,
        isOpen: !this.props.disabeld && !!this.props.open,
        isDisabled: !!this.props.disabeld,
        isFocused: !this.props.disabeld && this.props.focused,
        isLoading: this.props.loading,
        inputValue: this.props.inputValue || '',
        value: value.slice(0, this.props.maxValues),
      },
    };

    this.setAsyncEnvironment();

    this.instancePrefix = 'select-' + (this.props.instanceId || ++instanceId);
  }

  getState = (): State => {
    return this.state;
  };

  setProps(props: OptionalProps): Select {
    const hasProp = (key: keyof OptionalProps): boolean =>
      Object.prototype.hasOwnProperty.call(props, key);

    const previousProps = this.props;
    const previousShowDragHandle = previousProps.showDragHandle;
    this.props = {
      ...defaults,
      ...previousProps,
      ...props,
      asyncOptions: { ...previousProps.asyncOptions, ...props.asyncOptions },
    } as Props;
    this.props.loadOptions = this.props.loadOptions || defaults.loadOptions!;
    if (previousShowDragHandle !== this.props.showDragHandle)
      this.valueDrag.onDragEnd();
    this.valueDrag.validate();

    const stateProps: Partial<State> = {};

    if (hasProp('options') && this.props.options !== undefined) {
      stateProps.options = this.props.options;
    }
    if (hasProp('open') && this.props.open !== undefined) {
      stateProps.isOpen = this.props.open;
    }
    if (hasProp('focused') && this.props.focused !== undefined) {
      stateProps.isFocused = this.props.focused;
    }
    if (hasProp('loading') && this.props.loading !== undefined) {
      stateProps.isLoading = this.props.loading;
    }
    if (hasProp('inputValue')) {
      stateProps.inputValue = this.props.inputValue || '';
    }
    if (hasProp('value') || hasProp('maxValues')) {
      const value = hasProp('value')
        ? cleanValue(this.props.value)
        : this._state.value;
      stateProps.value = value.slice(0, this.props.maxValues);
    }

    stateProps.isDisabled = !!this.props.disabeld;
    if (stateProps.isDisabled) {
      stateProps.isOpen = false;
      stateProps.isFocused = false;
      stateProps.focusedValue = [];
      this.openAfterFocus = false;
      this.cancelAsync();
      stateProps.isLoading = false;
      this.blurInput();
    }
    if (hasProp('inputValue') && stateProps.inputValue !== this._state.inputValue) {
      this.cancelAsync();
      if (this.props.async) stateProps.isLoading = false;
    }
    // Inline loaders can change identity on each render. Queued loads read the
    // current loader when they execute; active requests keep their original one.
    if (
      previousProps.async !== this.props.async ||
      previousProps.asyncOptions.delay !== this.props.asyncOptions.delay
    ) {
      this.setAsyncEnvironment();
      stateProps.isLoading = false;
    }

    // UI packages also need to render changes to configuration-only props.
    this.setState(stateProps);

    return this;
  }

  /** Cancel scheduled and active loads, including custom loaders that ignore abort. */
  cancelAsync(): void {
    this.asyncInputChange?.cancel();
    this.asyncInputChange = null;
    this.abortController?.abort();
    this.abortController = null;
  }

  /** Release resources when a UI instance is removed. Safe to call repeatedly. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelAsync();
    this.valueDrag.dispose();
    this.stopListeningComposition();
    this.stopListeningToTouch();
    this.removeAllListeners();
    this.controlRef = null;
    this.menuListRef = null;
    this.inputRef = null;
    this.focusedOptionRef = null;
  }

  setAsyncEnvironment() {
    this.cancelAsync();
    if (!this.props.async || this.disposed || this.props.disabeld) return;

    this.asyncInputChange = debounce((inputValue: string) => {
      if (inputValue !== this._state.inputValue || this.disposed) return;
      const cachedOptions = this.getAsyncCache(inputValue);
      if (cachedOptions) {
        this.setState({ options: cachedOptions, isLoading: false });
        this.focusOption();
        return;
      }
      if (!inputValue) {
        this.setState({ isLoading: false });
        return;
      }

      const controller = (this.abortController = new AbortController());
      const isCurrent = () =>
        !this.disposed &&
        !controller.signal.aborted &&
        this.abortController === controller &&
        inputValue === this._state.inputValue;
      const callback = (options: Readonly<OptionsOrGroups>): void => {
        if (!isCurrent()) return;
        this.setAsyncCache(inputValue, [...options]);
        this.setState({ options: [...options], isLoading: false });
        this.focusOption();
      };
      const promise = this.props.loadOptions(
        inputValue,
        this.props,
        controller,
        callback
      );
      if (promise) {
        promise
          .then(callback)
          .catch((error) => {
            if (
              !isCurrent() ||
              error.name === 'AbortError' ||
              error.name === 'CanceledError'
            ) return;
            throw error;
          })
          .finally(() => {
            if (isCurrent()) this.setState({ isLoading: false });
          });
      }
    }, this.props.asyncOptions.delay);
  }

  getAsyncCache(key: string): OptionsOrGroups | null {
    return this.props.cacheOptions ? this.asyncCache[key] || null : null;
  }

  setAsyncCache(key: string, options: OptionsOrGroups): void {
    if (this.props.cacheOptions) this.asyncCache[key] = options;
  }

  onControlMouseDown = (event: MouseEvent): void => {
    if (this._state.isDisabled) return;
    // Event captured by indicators
    if (event.defaultPrevented) {
      return;
    }

    const { openMenuOnClick } = this.props;

    if (!this._state.isFocused) {
      if (openMenuOnClick) {
        this.openAfterFocus = true;
      }
      this.focusInput();
    } else if (!this._state.isOpen) {
      if (openMenuOnClick) {
        this.open();
      }
    } else {
      if (
        (event.target as HTMLElement).tagName !== 'INPUT' &&
        (event.target as HTMLElement).tagName !== 'TEXTAREA'
      ) {
        this.onMenuClose();
      }
    }

    if (
      (event.target as HTMLElement).tagName !== 'INPUT' &&
      (event.target as HTMLElement).tagName !== 'TEXTAREA'
    ) {
      event.preventDefault();
    }
  };

  onDropdownIndicatorMouseDown = (event: MouseEvent) => {
    // Ignore mouse events that weren't triggered by the primary button
    if (event && event.type === 'mousedown' && event.button !== 0) {
      return;
    }

    const { multiple, disabeld } = this.props;

    if (disabeld) return;

    this.focusInput();

    if (this._state.isOpen) {
      this.setState({ inputIsHiddenAfterUpdate: !multiple });
      this.onMenuClose();
    } else {
      this.open();
    }
    event.preventDefault();
  };

  onClearIndicatorMouseDown = (event: MouseEvent) => {
    if (this._state.isDisabled) return;
    // ignore mouse events that weren't triggered by the primary button
    if (event && event.type === 'mousedown' && event.button !== 0) {
      return;
    }
    this.clearValue();
    event.preventDefault();
    this.openAfterFocus = false;

    if (event.type === 'touchend') {
      this.focusInput();
    } else {
      setTimeout(() => this.focusInput());
    }
  };

  onValueMouseDown = (event: MouseEvent, option: Option) => {
    if (this._state.isDisabled) return;
    // Ignore mouse events that weren't triggered by the primary button
    if (event && event.type === 'mousedown' && event.button !== 0) {
      return;
    }

    event.stopPropagation();

    if (!this.valueDrag.prepare(event)) event.preventDefault();
  };

  onMenuMouseDown = (event: MouseEvent): void => {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    this.focusInput();
  };

  onMenuMouseMove = (event: MouseEvent): void => {
    this.blockOptionHover = false;
  };

  onScroll = (event: Event) => {
    if (!this._state.isOpen || this._state.isDisabled) return;
    const { closeMenuOnScroll } = this.props;
    const doc = this.controlRef?.ownerDocument ||
      (typeof document !== 'undefined' ? document : null);
    const pageScroll = doc && (
      event.target === doc ||
      event.target === doc.documentElement ||
      event.target === doc.body ||
      event.target === doc.defaultView
    );
    if (
      (closeMenuOnScroll === true && pageScroll) ||
      (typeof closeMenuOnScroll === 'function' && closeMenuOnScroll(event))
    ) {
      this.onMenuClose();
    }
  };

  updated(): void {
    if (
      this.menuListRef &&
      this.focusedOptionRef &&
      this.scrollToFocusedOptionOnUpdate
    ) {
      scrollIntoView(this.menuListRef, this.focusedOptionRef);
      this.scrollToFocusedOptionOnUpdate = false;
    }
  }

  /**
   * Composition Handlers
   */

  startListeningComposition() {
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener(
        'compositionstart',
        this.onCompositionStart,
        false
      );
      document.addEventListener('compositionend', this.onCompositionEnd, false);
    }
  }

  stopListeningComposition() {
    if (typeof document !== 'undefined' && document.removeEventListener) {
      document.removeEventListener('compositionstart', this.onCompositionStart);
      document.removeEventListener('compositionend', this.onCompositionEnd);
    }
  }

  onCompositionStart = () => {
    this.isComposing = true;
  };

  onCompositionEnd = () => {
    this.isComposing = false;
  };

  /**
   * Touch Event Handlers
   */

  startListeningToTouch() {
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('touchstart', this.onTouchStart, false);
      document.addEventListener('touchmove', this.onTouchMove, false);
      document.addEventListener('touchend', this.onTouchEnd, false);
    }
  }

  stopListeningToTouch() {
    if (typeof document !== 'undefined' && document.removeEventListener) {
      document.removeEventListener('touchstart', this.onTouchStart);
      document.removeEventListener('touchmove', this.onTouchMove);
      document.removeEventListener('touchend', this.onTouchEnd);
    }
  }

  onTouchStart = ({ touches }: TouchEvent) => {
    const touch = touches && touches.item(0);
    if (!touch) {
      return;
    }

    this.initialTouchX = touch.clientX;
    this.initialTouchY = touch.clientY;
    this.userIsDragging = false;
  };

  onTouchMove = ({ touches }: TouchEvent) => {
    const touch = touches && touches.item(0);
    if (!touch) {
      return;
    }

    const deltaX = Math.abs(touch.clientX - this.initialTouchX);
    const deltaY = Math.abs(touch.clientY - this.initialTouchY);
    const moveThreshold = 5;

    this.userIsDragging = deltaX > moveThreshold || deltaY > moveThreshold;
  };

  onTouchEnd = (event: TouchEvent) => {
    if (this.userIsDragging) return;

    // close the menu if the user taps outside
    // we're checking on event.target here instead of event.currentTarget, because we want to assert information
    // on events on child elements, not the document (which we've attached this handler to).
    if (
      this.controlRef &&
      !this.controlRef.contains(event.target as Node) &&
      this.menuListRef &&
      !this.menuListRef.contains(event.target as Node)
    ) {
      this.blurInput();
    }

    // reset move vars
    this.initialTouchX = 0;
    this.initialTouchY = 0;
  };

  onClearIndicatorTouchEnd = (event: MouseEvent) => {
    if (this.userIsDragging) return;

    this.onClearIndicatorMouseDown(event);
  };

  onDropdownIndicatorTouchEnd = (event: MouseEvent) => {
    if (this.userIsDragging) return;

    this.onDropdownIndicatorMouseDown(event);
  };

  /**
   * Consumer Handlers
   */

  onMenuOpen(): void {
    if (this._state.isOpen || this._state.isDisabled) return;

    if (this.props.onMenuOpen) {
      this.props.onMenuOpen();
    }

    if (this._state.inputValue.length >= this.props.minInputLength) {
      this.setState({
        isOpen: this.props.open !== undefined ? this.props.open : true,
      });
    }

    this.emit('menu-open');
  }

  onMenuClose(): void {
    const { clearInputOnClose, inputValue, onMenuClose, multiple } = this.props;

    if (clearInputOnClose || (clearInputOnClose === undefined && !multiple)) {
      this.onInputChange('', {
        action: 'menu-close',
        prevInputValue: inputValue,
      });
    }

    if (onMenuClose) {
      onMenuClose();
    }

    this.setState({
      isOpen: !this.props.disabeld &&
        (this.props.open !== undefined ? this.props.open : false),
      options: this.props.options,
    });

    this.emit('menu-close');
  }

  onInputChange(value: string, actionMeta: InputActionMeta): void {
    let newValue;
    const { inputIsHiddenAfterUpdate } = this._state;

    if (typeof this.props.onInputChange === 'function') {
      newValue = this.props.onInputChange(value, actionMeta);
    }

    const nextInputValue = newValue !== undefined ? newValue : value;
    const inputChanged = nextInputValue !== this._state.inputValue;
    if (inputChanged) this.cancelAsync();
    this.setState({
      ...(this.props.async && inputChanged ? { isLoading: false } : {}),
      inputValue: nextInputValue,
      inputIsHidden:
        inputIsHiddenAfterUpdate !== null ? inputIsHiddenAfterUpdate : false,
      inputIsHiddenAfterUpdate: undefined,
    });

    if (this._state.isOpen) {
      this.setState({
        focusedOption: this.getFocusedOption(),
      });
    }

    this.emit('input-change', value, actionMeta);
  }

  handleInputChange = (event: InputEvent) => {
    if (this._state.isDisabled || !this.props.searchable) {
      (event.currentTarget as HTMLInputElement).value = this._state.inputValue;
      return;
    }
    const { async, minInputLength, inputValue: prevInputValue } = this.props;
    let inputValue = (event.currentTarget as HTMLInputElement).value;
    this.setState({ inputIsHiddenAfterUpdate: false });

    if (this._state.focusedOption && this._state.focusedOption.__isNew__) {
      this.setState({
        focusedOption: null,
      });
    }

    this.onInputChange(inputValue, { action: 'input-change', prevInputValue });
    inputValue = this._state.inputValue;

    if (inputValue.length >= minInputLength) {
      if (async) {
        this.setAsyncEnvironment();
        const cachedOptions = this.getAsyncCache(inputValue);
        this.setState({
          options: cachedOptions || [],
        });
        if (!cachedOptions) {
          this.setState({ isLoading: true });
          this.asyncInputChange?.(inputValue);
        } else {
          this.setState({ isLoading: false });
          this.focusOption();
        }
      }

      this.onMenuOpen();
    } else {
      this.onMenuClose();
    }
  };

  onInputFocus = (event: FocusEvent): void => {
    if (this._state.isDisabled) return;
    if (this.valueDrag.preservesInputFocus()) return;
    const { inputValue: prevInputValue } = this._state;
    this.onInputChange('', { action: 'input-focus', prevInputValue });

    if (this.props.onFocus) {
      this.props.onFocus(event);
    }

    this.setState({
      inputIsHiddenAfterUpdate: false,
      isFocused: true,
    });

    if (this.openAfterFocus || this.props.openMenuOnFocus) {
      this.open();
    }

    this.openAfterFocus = false;

    this.emit('input-focus');
  };

  onInputBlur = (event: FocusEvent): void => {
    if (this.valueDrag.preservesInputFocus()) return;
    const { inputValue: prevInputValue } = this._state;
    if (
      !this.props.disabeld &&
      this.menuListRef &&
      this.menuListRef.contains(document.activeElement)
    ) {
      this.inputRef!.focus();
      return;
    }
    if (this.props.onBlur) {
      this.props.onBlur(event);
    }
    this.onInputChange('', { action: 'input-blur', prevInputValue });
    this.onMenuClose();
    this.setState({
      focusedValue: [],
      isFocused: false,
    });

    this.emit('input-blur');
  };

  onOptionHover = (focusedOption: Option): void => {
    if (this._state.isDisabled) return;
    if (this.blockOptionHover || this._state.focusedOption === focusedOption) {
      return;
    }
    this.setState({ focusedOption });
  };

  shouldHideSelectedOptions(): boolean {
    return shouldHideSelectedOption(this.props);
  }

  focusOption = (direction: FocusDirection = 'first') => {
    const { pageSize } = this.props;
    const { focusedOption } = this._state;
    const options = this.getFocusableOptions();

    if (!options.length) return;
    let nextFocus = 0; // handles 'first'
    let focusedIndex = -1;
    if (focusedOption) {
      focusedIndex = options
        .map((option) => option.value)
        .indexOf(focusedOption.value);
    }

    if (direction === 'up') {
      nextFocus = focusedIndex > 0 ? focusedIndex - 1 : options.length - 1;
    } else if (direction === 'down') {
      nextFocus = (focusedIndex + 1) % options.length;
    } else if (direction === 'pageup') {
      nextFocus = focusedIndex - pageSize;
      if (nextFocus < 0) nextFocus = 0;
    } else if (direction === 'pagedown') {
      nextFocus = focusedIndex + pageSize;
      if (nextFocus > options.length - 1) nextFocus = options.length - 1;
    } else if (direction === 'last') {
      nextFocus = options.length - 1;
    }

    this.scrollToFocusedOptionOnUpdate = true;
    this.setState({
      focusedValue: [],
      focusedOption: options[nextFocus],
    });
    this.emit('focus-option');
  };

  onChange = (newValue: ChangeValue, actionMeta: ActionMeta): void => {
    const { onChange, maxValues } = this.props;

    newValue = newValue.slice(0, maxValues);

    if (onChange) {
      onChange(newValue, actionMeta);
    } else {
      this.setState({
        value: newValue,
      });
    }

    this.emit('change', newValue, actionMeta);
  };

  /**
   * Keyboard Handlers
   */

  onKeyDown = (event: KeyboardEvent): void => {
    const {
      multiple,
      clearable,
      escapeClearsValue,
      onKeyDown,
      keyMap,
      backspaceFocusesValue,
      backspaceRemovesValue,
      delimiters,
    } = this.props;
    const { isOpen, isDisabled, inputValue, focusedValue } = this._state;
    const focusedOption = this.getFocusedOption();

    if (isDisabled) return;

    if (typeof onKeyDown === 'function') {
      onKeyDown(event);
      if (event.defaultPrevented) {
        return;
      }
    }

    // Block option hover events when the user has just pressed a key
    this.blockOptionHover = true;

    const el = event.currentTarget as HTMLInputElement;
    const action = keyMap[event.code] || event.code;
    const isImeEvent = event.isComposing || event.key === 'Process';

    switch (action) {
      case 'Escape':
        if (isOpen) {
          this.setState({ inputIsHiddenAfterUpdate: false });
          this.onInputChange('', {
            action: 'menu-close',
            prevInputValue: inputValue,
          });
          this.onMenuClose();
        } else if (clearable && escapeClearsValue) {
          this.clearValue();
        }
        break;
      case 'PageUp':
        if (!isOpen) return;
        this.focusOption('pageup');
        break;
      case 'PageDown':
        if (!isOpen) return;
        this.focusOption('pagedown');
        break;
      case 'Last':
        if (!isOpen) return;
        this.open('last');
        break;
      case 'First':
        if (!isOpen) return;
        this.open('first');
        break;
      case 'Up':
        if (isOpen) {
          this.focusOption('up');
        } else {
          this.open('last');
        }
        break;
      case 'Down':
        if (isOpen) {
          this.focusOption('down');
        } else {
          this.open();
        }
        break;
      case 'Left':
        if (!multiple || inputValue) {
          return;
        }
        this.focusValueDirection('prev', event.shiftKey);
        break;
      case 'Right':
        if (!multiple || inputValue) {
          return;
        }
        this.focusValueDirection('next', event.shiftKey);
        break;
      case 'Delete':
        if (
          (event.code === 'Backspace' && !el.selectionEnd) ||
          (el.selectionStart === el.value.length && event.code === 'Delete')
        ) {
          if (!backspaceRemovesValue) return;
          if (multiple) {
            if (backspaceRemovesValue && focusedValue.length) {
              this.removeValue(focusedValue);
              this.focusInput();
              return;
            }
            if (backspaceFocusesValue) {
              this.focusValueDirection('prev');
              return;
            }
          } else if (clearable) {
            this.clearValue();
          }
        } else {
          return;
        }
        break;
      case 'Select':
        if ((!multiple && !isOpen) || isImeEvent) {
          // Ignore keydown event from Input Method Editor (IME)
          return;
        }
        if (this.isComposing) return;
        if (focusedOption) {
          this.selectOption(focusedOption);
        } else {
          // Allow tabbing out of the control when the menu is closed
          return;
        }
        break;
      case 'SelectAll':
        if ((!event.ctrlKey && !event.metaKey) || inputValue) {
          return;
        }
        this.focusValueDirection('all');
        break;
      case 'Copy':
        if ((!event.ctrlKey && !event.metaKey) || inputValue) {
          return;
        }
        this.copyFocusedValue();
        return;
      case 'Cut':
        if ((!event.ctrlKey && !event.metaKey) || inputValue) {
          return;
        }
        this.copyFocusedValue();
        if (focusedValue.length) {
          this.removeValue(focusedValue);
        }
        return;
      default:
        if (!(event.ctrlKey || event.shiftKey) && focusedValue.length) {
          this.clearFocusedValue();
        }

        if (multiple && delimiters.includes(event.key)) {
          if ((!multiple && !isOpen) || isImeEvent) {
            // Ignore keydown event from Input Method Editor (IME)
            return;
          }
          if (this.isComposing) return;
          if (focusedOption) {
            event.preventDefault();
            this.selectOption(focusedOption);
          }
        }

        return;
    }

    event.preventDefault();
  };

  /**
   * Methods
   */

  setValue = (
    newValue: ChangeValue,
    action: SetValueAction,
    option?: Option
  ): void => {
    const { closeMenuOnSelect, multiple } = this.props;
    this.onInputChange('', { action: 'set-value' });
    if (closeMenuOnSelect) {
      this.setState({ inputIsHiddenAfterUpdate: !multiple });
      this.onMenuClose();
    }

    this.onChange(newValue, { action, option });
  };

  selectOption = (newValue: Option) => {
    if (this._state.isDisabled) return;
    const { getNewOptionData, blurInputOnSelect, multiple, name } = this.props;
    const { value, inputValue } = this._state;
    const deselected = multiple && this.isOptionSelected(newValue, value);
    const isDisabled = this.isOptionDisabled(newValue, value);

    if (newValue.__isNew__) {
      newValue = getNewOptionData(inputValue, inputValue);
    }

    if (deselected) {
      const candidate = this.getOptionValue(newValue);
      this.setValue(
        value.filter((i) => this.getOptionValue(i) !== candidate),
        'deselect-option',
        newValue
      );
    } else if (!isDisabled) {
      // Select option if option is not disabled
      if (multiple) {
        this.setValue([...value, newValue], 'select-option', newValue);
      } else {
        this.setValue([newValue], 'select-option');
      }
    } else {
      this.ariaOnChange(newValue, {
        action: 'select-option',
        option: newValue,
        name,
      });
      return;
    }

    if (blurInputOnSelect) {
      this.blurInput();
    }
  };

  getValue = (): Value => {
    return this.state.value;
  };

  isValueSortable = (): boolean => {
    return (
      this.props.multiple &&
      this.props.sortable &&
      !this.props.disabeld &&
      !this.state.isDisabled
    );
  };

  /** Move one selected value to its final index without changing input/menu state. */
  reorderValue = (fromIndex: number, toIndex: number): Select => {
    const { value, focusedValue } = this.state;
    if (
      !this.isValueSortable() ||
      !Number.isInteger(fromIndex) ||
      !Number.isInteger(toIndex) ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= value.length ||
      toIndex >= value.length ||
      fromIndex === toIndex
    )
      return this;

    const nextValue = value.slice();
    const [option] = nextValue.splice(fromIndex, 1);
    nextValue.splice(toIndex, 0, option);
    this.setState({
      focusedValue: nextValue.filter((item) => focusedValue.includes(item)),
    });
    this.onChange(nextValue, {
      action: 'reorder-value',
      option,
      fromIndex,
      toIndex,
    });
    return this;
  };

  getFocusedValue = (): Value => {
    return this.props.multiple ? this.state.focusedValue : this.state.value;
  };

  getFocusedValues = (): any[] => {
    return this.props.multiple
      ? this.state.focusedValue.map((v) => v.value)
      : this.state.value.map((v) => v.value);
  };

  removeValue(removedValue: Option | Options): Select {
    this.onInputChange('', { action: 'input-change' });

    if (!Array.isArray(removedValue)) {
      removedValue = [removedValue];
    }

    if (removedValue.length) {
      const newValue = this.getValue().filter((value: Option) => {
        return removedValue.indexOf(value) === -1;
      });

      this.setState({
        focusedValue: [],
        inputIsHiddenAfterUpdate: false,
        inputIsHidden: false,
      });

      this.onChange(newValue, {
        action: 'remove-value',
        removedValue: removedValue as Options,
      });
    }

    return this;
  }

  clearValue = (): Select => {
    const { value } = this._state;

    this.onChange([], {
      action: 'clear',
      removedValue: value,
    });

    return this;
  };

  setInputValue(value: string): Select {
    const inputChanged = value !== this._state.inputValue;
    if (inputChanged) this.cancelAsync();
    this.setState({
      inputValue: value,
      ...(this.props.async && inputChanged ? { isLoading: false } : {}),
    });

    return this;
  }

  focusInput(): void {
    if (!this.inputRef || this._state.isDisabled || this.disposed) return;
    this.inputRef.focus();
  }

  blurInput(): void {
    if (!this.inputRef) return;
    this.inputRef.blur();
  }

  focus = this.focusInput;

  blur = this.blurInput;

  open(focusOption: 'first' | 'last' = 'first'): Select {
    if (this._state.isDisabled || this.disposed) return this;
    const { value, isFocused } = this._state;
    const focusableOptions = this.buildFocusableOptions();
    let openAtIndex = focusOption === 'first' ? 0 : focusableOptions.length - 1;

    if (!this.props.multiple) {
      const selectedIndex = focusableOptions.indexOf(value[0]);
      if (selectedIndex > -1) {
        openAtIndex = selectedIndex;
      }
    }

    // only scroll if the menu isn't already open
    this.scrollToFocusedOptionOnUpdate = !(isFocused && this.menuListRef);

    this.setState({
      inputIsHiddenAfterUpdate: false,
      inputIsHidden: false,
      focusedValue: [],
      focusedOption: focusableOptions[openAtIndex],
    });

    this.onMenuOpen();

    return this;
  }

  close(): Select {
    this.setState({ isOpen: false });

    return this;
  }

  setState(props: Partial<State>): Select {
    this._state = { ...this._state, ...props };
    this.valueDrag.validate();
    this.emit('state-updated');
    return this;
  }

  createOption(inputValue: string): void {
    const {
      allowCreateWhileLoading,
      createOptionPosition,
      formatCreateLabel,
      isValidNewOption,
      getNewOptionData,
      onCreateOption,
      getOptionValue,
      getOptionLabel,
    } = this.props;
    const { value, options, isLoading } = this._state;

    if (isLoading && !allowCreateWhileLoading) return;
    if (
      isValidNewOption(inputValue, cleanValue(value), options, {
        getOptionValue,
        getOptionLabel,
      })
    ) {
      if (onCreateOption) {
        onCreateOption(inputValue);
      } else {
        const newOption = getNewOptionData(
          inputValue,
          formatCreateLabel(inputValue)
        );
        const action: ActionMeta = {
          action: 'create-option',
          option: newOption,
        };
        this.onChange([newOption], action);
        this.setState({
          options:
            createOptionPosition === 'first'
              ? [newOption, ...this._state.options]
              : [...this._state.options, newOption],
        });
      }
    }
  }

  focusValue(
    option: Option,
    shiftKey: boolean = false,
    ctrlKey: boolean = false
  ): void {
    if (this._state.isDisabled) return;
    const { focusedValue, value } = this._state;
    const focusedIndex = value.indexOf(option);
    const firstFocusedIndex = Math.min(
      focusedIndex,
      value.indexOf(focusedValue[0])
    );
    const lastFocusedIndex = Math.max(
      focusedIndex,
      value.indexOf(focusedValue[focusedValue.length])
    );
    let sortedFocusedValue = Array(value.length);

    focusedValue.forEach((v) => {
      let k = value.indexOf(v);
      sortedFocusedValue[k] = ctrlKey ? v : null;
    });

    // ShiftKey only works to focus values, not unfocus.
    if (shiftKey) {
      value.forEach((v, k) => {
        if (k >= firstFocusedIndex && k <= lastFocusedIndex) {
          sortedFocusedValue[k] = v;
        }
      });
    } else {
      if (sortedFocusedValue[focusedIndex]) {
        sortedFocusedValue[focusedIndex] = null;
      } else {
        sortedFocusedValue[focusedIndex] = option;
      }
    }

    sortedFocusedValue = sortedFocusedValue.filter((v) => !!v);

    this.setState({
      inputIsHidden: !!sortedFocusedValue.length,
      focusedValue: sortedFocusedValue,
      focusedOption: null,
    });
  }

  focusValueDirection(
    direction: 'prev' | 'next' | 'all',
    multiple: boolean = false
  ): void {
    if (this._state.isDisabled) return;
    const { focusedValue, value } = this._state;
    const last = value.length - 1;
    let sortedFocusedValue = Array(value.length);
    let nextFocusedValue: Options = [];

    let focusedIndex = direction === 'prev' ? last : 0;
    let focusedEndIndex = direction === 'prev' ? 0 : last;
    focusedValue.forEach((v) => {
      let k = value.indexOf(v);
      sortedFocusedValue[k] = v;
      if (direction === 'prev') {
        focusedIndex = Math.min(k, focusedIndex);
        focusedEndIndex = Math.max(k, focusedEndIndex);
      } else {
        focusedIndex = Math.max(k, focusedIndex);
        focusedEndIndex = Math.min(k, focusedEndIndex);
      }
    });

    sortedFocusedValue = sortedFocusedValue.filter((v) => !!v);

    // Allow value selection in multiple mode only.
    if (!this.props.multiple || !value.length) return;

    if (direction === 'all') {
      nextFocusedValue = [...value];
    } else if (direction === 'prev') {
      if (focusedIndex !== null && focusedValue.length) {
        if (focusedIndex === 0 && !multiple) {
        } else if (focusedIndex === 0 && multiple) {
          nextFocusedValue = [...sortedFocusedValue];
          nextFocusedValue.splice(nextFocusedValue.length - 1, 1);
        } else if (focusedIndex === 0) {
          nextFocusedValue = [
            value[last],
            ...(multiple ? sortedFocusedValue : []),
          ];
        } else {
          nextFocusedValue = [
            value[focusedIndex - 1],
            ...(multiple ? sortedFocusedValue : []),
          ];
        }
        if (multiple && focusedEndIndex === 0) {
          nextFocusedValue.splice(nextFocusedValue.length - 1, 1);
        }
      } else {
        nextFocusedValue = [value[last]];
      }
    } else if (direction === 'next') {
      if (focusedIndex !== null && focusedValue.length) {
        if (focusedIndex === last && !multiple) {
        } else if (focusedIndex === last && multiple) {
          nextFocusedValue = [...sortedFocusedValue];
          nextFocusedValue.splice(0, 1);
        } else if (focusedIndex === last) {
          nextFocusedValue = [
            ...(multiple ? sortedFocusedValue : []),
            value[0],
          ];
        } else {
          nextFocusedValue = [
            ...(multiple ? sortedFocusedValue : []),
            value[focusedIndex + 1],
          ];
        }
      } else {
        nextFocusedValue = [value[0]];
      }
    }

    this.setState({
      inputIsHidden: !!nextFocusedValue.length,
      focusedValue: nextFocusedValue,
      focusedOption: null,
    });
  }

  clearFocusedValue() {
    if (this._state.focusedValue.length) {
      this.setState({
        focusedValue: [],
      });
    }
  }

  copyFocusedValue() {
    const props = this.props;
    let copyString = this.getFocusedValue()
      .map((option) => option[props.clipboardOptionProperty])
      .join(props.copyOptionDelimiter);

    navigator.clipboard.writeText(copyString);

    return this;
  }

  pasteValue(e: ClipboardEvent) {
    if (this._state.isDisabled) return;
    const { options, value } = this._state;
    const {
      creatable,
      delimiters,
      minInputLength,
      clipboardOptionProperty,
      getNewOptionData,
    } = this.props;
    const input = e.clipboardData!.getData('text');
    let tokens: string[] = [input];

    // Break input using delimiters option.
    if (delimiters.length) {
      let search = delimiters.join('|');
      let splitRegex = new RegExp(`(${search})`, 'ig');
      tokens = input.split(splitRegex);
    }

    const newValue: Option[] = tokens
      .map((token) => token.trim())
      .filter((token) => {
        return (
          token.length > 0 &&
          token.length >= minInputLength &&
          !delimiters.includes(token)
        );
      })
      .map((token) => {
        let matchingOption = null;
        options.some((option) => {
          const match = option[clipboardOptionProperty] === token;
          if (match) {
            matchingOption = option;
          }
        });

        if (matchingOption) return matchingOption;

        if (creatable && !this.props.async) {
          return getNewOptionData(token, token);
        }

        return null;
      })
      .filter((option: any): option is Option => {
        return (
          option &&
          !this.isOptionDisabled(option, value) &&
          !this.isOptionSelected(option, value)
        );
      });

    if (newValue.length) {
      this.setValue([...value, ...newValue], 'select-option');
      e.preventDefault();
    }
  }

  getCommonProps(): CommonProps {
    const {
      clearValue,
      getValue,
      getFocusedValue,
      getFocusedValues,
      getFocusedOption,
      getElementId,
      getThemeClass,
      getClass,
      getState,
      setValue,
      selectOption,
      props,
    } = this;
    const { multiple, rtl, options } = props;

    const hasValue = this.hasValue();

    return {
      clearValue,
      getValue,
      getFocusedValue,
      getFocusedValues,
      getFocusedOption,
      getElementId,
      getThemeClass,
      getClass,
      getState,
      hasValue,
      multiple,
      rtl,
      options,
      selectOption,
      setValue,
      selectProps: props,
    };
  }

  getThemeClass = (
    name: string,
    props: { [name: string]: any } = {}
  ): string => {
    if (!this.props.theme) {
      return '';
    }

    const themeClass = this.props.theme[name];
    if (typeof themeClass === 'function') {
      return themeClass({ ...this.getCommonProps(), ...props }) || '';
    }

    return themeClass || '';
  };

  getClass = (name: string): string => {
    if (!this.props.classNamePrefix) {
      return '';
    }
    return this.props.classNamePrefix + '__' + name;
  };

  getGroupLabel(data: Group): string {
    return getGroupLabel(this.props, data);
  }

  getOptionLabel(data: Option): string {
    return getOptionLabel(this.props, data);
  }

  getOptionValue(data: Option): string {
    return getOptionValue(this.props, data);
  }

  getElementId = (element: 'group' | 'input' | 'list' | 'option'): string => {
    return `${this.instancePrefix}-${element}`;
  };

  buildSelectOptions() {
    return buildSelectOptions(this.props, this._state, this._state.value);
  }

  getSelectOptions(): SelectOptionsOrGroups {
    return this._state.isOpen
      ? this.buildSelectOptions().slice(0, this.props.maxOptions)
      : [];
  }

  buildFocusableOptions(): Options {
    return buildFocusableOptions(this.props, this._state, this._state.value);
  }

  getFocusableOptions(): Options {
    return this._state.isOpen
      ? this.buildFocusableOptions().slice(0, this.props.maxOptions)
      : [];
  }

  getFocusedOption = (): Option | null => {
    const { focusedOption: lastFocusedOption } = this._state;
    const options = this.getFocusableOptions();
    return lastFocusedOption &&
      options.map((o) => o.value).indexOf(lastFocusedOption.value) > -1
      ? lastFocusedOption
      : options[0] || null;
  };

  getMenuPlacement = (menuEl: HTMLDivElement | null): MenuState => {
    const { props } = this;
    return getMenuPlacement({
      maxHeight: props.maxMenuHeight,
      menuEl: menuEl,
      minHeight: props.minMenuHeight,
      placement: props.menuPlacement,
      spacing: props.spacing,
      shouldScroll: props.menuShouldScrollIntoView,
      isFixedPosition: props.menuPosition === 'fixed',
    });
  };

  scrollToMenu = (
    menuEl: HTMLDivElement,
    placement: CoercedMenuPlacement
  ): void => {
    const { props } = this;
    scrollToMenu({
      menuEl: menuEl,
      placement: placement,
      isFixedPosition: props.menuPosition === 'fixed',
    });
  };

  /**
   * Helpers
   */

  ariaOnChange = (value: Option, actionMeta: ActionMeta) => {};

  hasValue(): boolean {
    return this._state.value.length > 0;
  }

  hasOptions(): boolean {
    return this._state.options.length > 0;
  }

  isClearable(): boolean {
    const { clearable, multiple } = this.props;

    if (clearable === undefined) return multiple;

    return clearable;
  }

  isOptionDisabled(option: Option, value: Value): boolean {
    return isOptionDisabled(this.props, option, value);
  }

  isOptionSelected(option: Option, value: Value): boolean {
    return isOptionSelected(this.props, option, value);
  }

  filterOption(option: FilterOptionOption, input: string): boolean {
    return filterOption(this.props, option, input);
  }

  formatOptionLabel(option: Option, context: FormatOptionLabelContext): any {
    if (typeof this.props.formatOptionLabel === 'function') {
      const { inputValue } = this.props;
      const { value } = this._state;
      return this.props.formatOptionLabel(option, {
        context,
        inputValue,
        value,
      });
    } else {
      return this.getOptionLabel(option);
    }
  }

  formatGroupLabel(group: Group): any {
    if (typeof this.props.formatGroupLabel === 'function') {
      return this.props.formatGroupLabel(group);
    } else {
      return this.getGroupLabel(group);
    }
  }
}

export default Select;
