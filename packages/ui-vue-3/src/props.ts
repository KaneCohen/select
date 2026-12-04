import Select from '@cohensive/select-core';
import { defaults } from '@cohensive/select-core/defaults';
import { State } from '@cohensive/select-core/types';
import { PropType } from 'vue';
import { DragHandleRenderer } from './types';

export const selectProps = {
  autoFocus: {
    type: Boolean,
    default: defaults.autoFocus,
  },

  backspaceFocusesValue: {
    type: Boolean,
    default: defaults.backspaceFocusesValue,
  },

  backspaceRemovesValue: {
    type: Boolean,
    default: defaults.backspaceRemovesValue,
  },

  blurInputOnSelect: {
    type: Boolean,
    default: defaults.blurInputOnSelect,
  },

  captureMenuScroll: {
    type: Boolean,
    default: defaults.captureMenuScroll,
  },

  className: {
    type: String,
    default: defaults.className,
  },

  classNamePrefix: {
    type: String,
    default: 'vue-select',
  },

  clearable: {
    type: Boolean,
    default: defaults.clearable,
  },

  clearInputOnClose: {
    type: Boolean,
    default: defaults.clearInputOnClose,
  },

  clipboardOptionProperty: {
    type: String,
    default: defaults.clipboardOptionProperty,
  },

  closeMenuOnScroll: {
    type: [Boolean, Function],
    default: defaults.closeMenuOnScroll,
  },

  closeMenuOnSelect: {
    type: Boolean,
    default: defaults.closeMenuOnSelect,
  },

  controlShouldRenderValue: {
    type: Boolean,
    default: defaults.controlShouldRenderValue,
  },

  copyOptionDelimiter: {
    type: String,
    default: defaults.copyOptionDelimiter,
  },

  creatable: {
    type: Boolean,
    default: defaults.creatable,
  },

  delimiters: {
    type: Array,
    default: () => defaults.delimiters,
  },

  disabeld: {
    type: Boolean,
    default: defaults.disabeld,
  },

  dragHandle: {
    type: Function as PropType<DragHandleRenderer>,
    default: defaults.dragHandle,
  },

  escapeClearsValue: {
    type: Boolean,
    default: defaults.escapeClearsValue,
  },

  filterOption: {
    type: Function,
    default: defaults.filterOption,
  },

  formatGroupLabel: {
    type: Function,
    default: defaults.formatGroupLabel,
  },

  formatOptionLabel: {
    type: Function,
    default: defaults.formatOptionLabel,
  },

  getGroupLabel: {
    type: Function,
    default: defaults.getGroupLabel,
  },

  getOptionLabel: {
    type: Function,
    default: defaults.getOptionLabel,
  },

  getOptionValue: {
    type: Function,
    default: defaults.getOptionValue,
  },

  hideSelectedOptions: {
    type: Boolean,
    default: defaults.hideSelectedOptions,
  },

  id: {
    type: String,
    default: defaults.id,
  },

  inputId: {
    type: String,
    default: defaults.inputId,
  },

  inputType: {
    type: String,
    default: defaults.inputType,
  },

  inputValue: {
    type: String,
    default: defaults.inputValue,
  },

  isOptionDisabled: {
    type: Function,
    default: defaults.isOptionDisabled,
  },

  isOptionSelected: {
    type: Function,
    default: defaults.isOptionSelected,
  },

  keyMap: {
    type: Object,
    default: () => defaults.keyMap,
  },

  loading: {
    type: Boolean,
    default: defaults.loading,
  },

  loadingMessage: {
    type: [String, Function],
    default: defaults.loadingMessage,
  },

  maxMenuHeight: {
    type: Number,
    default: defaults.maxMenuHeight,
  },

  maxOptions: {
    type: Number,
    default: defaults.maxOptions,
  },

  maxValues: {
    type: Number,
    default: defaults.maxValues,
  },

  menuPlacement: {
    type: String,
    default: defaults.menuPlacement,
  },

  menuPosition: {
    type: String,
    default: defaults.menuPosition,
  },

  menuShouldBlockScroll: {
    type: Boolean,
    default: defaults.menuShouldBlockScroll,
  },

  menuShouldScrollIntoView: {
    type: Boolean,
    default: defaults.menuShouldScrollIntoView,
  },

  minInputLength: {
    type: Number,
    default: defaults.minInputLength,
  },

  modelValue: {
    type: [Object, Array],
    default: () => defaults.value,
  },

  multiple: {
    type: Boolean,
    default: defaults.multiple,
  },

  name: {
    type: String,
    default: defaults.name,
  },

  noOptionsMessage: {
    type: [String, Function],
    default: defaults.noOptionsMessage,
  },

  onBlur: {
    type: Function,
    default: defaults.onBlur,
  },

  onChange: {
    type: Function,
    default: defaults.onChange,
  },

  onFocus: {
    type: Function,
    default: defaults.onFocus,
  },

  onInputChange: {
    type: Function,
    default: defaults.onInputChange,
  },

  onKeyDown: {
    type: Function,
    default: defaults.onKeyDown,
  },

  onMenuClose: {
    type: Function,
    default: defaults.onMenuClose,
  },

  onMenuOpen: {
    type: Function,
    default: defaults.onMenuOpen,
  },

  onMenuScrollToBottom: {
    type: Function,
    default: defaults.onMenuScrollToBottom,
  },

  onMenuScrollToTop: {
    type: Function,
    default: defaults.onMenuScrollToTop,
  },

  open: {
    type: Boolean,
    default: defaults.open,
  },

  openMenuOnClick: {
    type: Boolean,
    default: defaults.openMenuOnClick,
  },

  openMenuOnFocus: {
    type: Boolean,
    default: defaults.openMenuOnFocus,
  },

  options: {
    type: Array,
    default: () => defaults.options,
  },

  pageSize: {
    type: Number,
    default: defaults.pageSize,
  },

  placeholder: {
    type: String,
    default: defaults.placeholder,
  },

  rtl: {
    type: Boolean,
    default: defaults.rtl,
  },

  screenReaderStatus: {
    type: Function,
    default: defaults.screenReaderStatus,
  },

  searchable: {
    type: Boolean,
    default: defaults.searchable,
  },

  setValueOnBlur: {
    type: Boolean,
    default: defaults.setValueOnBlur,
  },

  setValueOnPaste: {
    type: Boolean,
    default: defaults.setValueOnPaste,
  },

  showDragHandle: {
    type: Boolean,
    default: defaults.showDragHandle,
  },

  showLoadingMessage: {
    type: Boolean,
    default: defaults.showLoadingMessage,
  },

  showNoOptionsMessage: {
    type: Boolean,
    default: defaults.showNoOptionsMessage,
  },

  sortable: {
    type: Boolean,
    default: defaults.sortable,
  },

  spacing: {
    type: Object,
    default: () => defaults.spacing,
  },

  tabIndex: {
    type: String,
    default: defaults.tabIndex,
  },

  tailwind: {
    type: Boolean,
    default: false,
  },

  theme: {
    type: Object,
    default: () => defaults.theme,
  },

  value: {
    type: [Object, Array],
    default: () => defaults.value,
  },
};

export const creatableProps = {
  allowCreateWhileLoading: {
    type: Boolean,
    default: defaults.allowCreateWhileLoading,
  },

  createOptionPosition: {
    type: String,
    default: defaults.createOptionPosition,
  },

  formatCreateLabel: {
    type: Function,
    default: defaults.formatCreateLabel,
  },

  getNewOptionData: {
    type: Function,
    default: defaults.getNewOptionData,
  },

  isValidNewOption: {
    type: Function,
    default: defaults.isValidNewOption,
  },

  onCreateOption: {
    type: Function,
  },
};

export const asyncProps = {
  async: {
    type: Boolean,
    default: defaults.async,
  },

  asyncOptions: {
    type: Object,
    default: defaults.asyncOptions,
  },

  cacheOptions: {
    type: Boolean,
    default: defaults.cacheOptions,
  },

  defaultOptions: {
    type: [Array, Boolean],
    default: defaults.defaultOptions,
  },

  isLoading: {
    type: Boolean,
    default: defaults.isLoading,
  },

  loadOptions: {
    type: Function,
    default: defaults.loadOptions,
  },
};

export const commonProps = {
  select: {
    type: Object as PropType<Select>,
    required: true,
  },

  slots: {
    type: Object as PropType<object>,
    required: true,
  },

  state: {
    type: Object as PropType<State>,
    required: true,
  },
};

export const selectCommonProps = {
  clearValue: {
    type: Function,
  },

  getClass: {
    type: Function,
  },

  getElementId: {
    type: Function,
  },

  getFocusedOption: {
    type: Function,
  },

  getFocusedValue: {
    type: Function,
  },

  getFocusedValues: {
    type: Function,
  },

  getState: {
    type: Function,
  },

  getThemeClass: {
    type: Function,
  },

  getValue: {
    type: Function,
  },

  hasValue: {
    type: Boolean,
  },

  multiple: {
    type: Boolean,
  },

  options: {
    type: Array,
  },

  rtl: {
    type: Boolean,
  },

  selectOption: {
    type: Function,
  },

  selectProps: {
    type: Object,
  },

  setValue: {
    type: Function,
  },
};

export default { ...selectProps, ...creatableProps, ...asyncProps };
