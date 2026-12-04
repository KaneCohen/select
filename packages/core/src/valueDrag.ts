import type Select from './select';
import type { Option, Options } from './types';

const dragType = 'application/x-cohensive-select-value';
const interactive =
  'button, a, input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="button"]';
let dragId = 0;

/** Native drag lifecycle shared by the UI packages. No document listeners at rest. */
export default class ValueDrag {
  private snapshot: Options | null = null;
  private transferId: string | null = null;
  private document: Document | null = null;
  private pending = false;
  private inputHadFocus = false;
  private blockedStart = false;
  private suppressClick = false;
  private clickTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private select: Select) {}

  preservesInputFocus(): boolean {
    return this.pending || this.snapshot !== null;
  }

  private canStart(event: MouseEvent, token: HTMLElement): boolean {
    let target = event.target as Element | null;
    if (target && typeof target.closest !== 'function')
      target = target.parentElement;
    if (!target || !token.contains(target)) return false;
    const handle = target.closest('[data-value-drag-handle]');
    if (this.select.props.showDragHandle) {
      return !!handle && token.contains(handle) && !target.closest(interactive);
    }
    return !target.closest(interactive);
  }

  prepare = (event: MouseEvent): boolean => {
    const token = event.currentTarget as HTMLElement;
    this.blockedStart =
      !this.select.isValueSortable() ||
      event.button !== 0 ||
      !this.canStart(event, token);
    if (this.blockedStart) return false;

    if (!this.pending) {
      this.pending = true;
      this.document = token.ownerDocument;
      this.inputHadFocus = this.document.activeElement === this.select.inputRef;
      this.document.addEventListener('mouseup', this.onRelease);
      this.document.addEventListener('pointerup', this.onRelease);
      this.document.addEventListener('pointercancel', this.onRelease);
      this.document.defaultView?.addEventListener('blur', this.onWindowBlur);
    }
    return true;
  };

  private onRelease = (): void => {
    // Native dragging cancels the source pointer before the drop occurs.
    if (!this.snapshot) this.finish();
  };

  private onWindowBlur = (): void => {
    this.inputHadFocus = false;
    this.finish();
  };

  onDragStart = (event: DragEvent, option: Option): void => {
    const token = event.currentTarget as HTMLElement;
    if (
      !this.select.isValueSortable() ||
      this.blockedStart ||
      !this.canStart(event, token) ||
      !event.dataTransfer
    ) {
      event.preventDefault();
      this.finish();
      return;
    }

    const value = this.select.state.value;
    const source = value.find(
      (item) =>
        this.select.getOptionValue(item) === this.select.getOptionValue(option)
    );
    if (!source) {
      event.preventDefault();
      this.finish();
      return;
    }

    event.stopPropagation();
    this.snapshot = value.slice();
    this.transferId = `${this.select.instancePrefix}-${++dragId}`;
    this.suppressClick = true;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(dragType, this.transferId);
    const rect = token.getBoundingClientRect();
    event.dataTransfer.setDragImage(
      token,
      Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      Math.max(0, Math.min(rect.height, event.clientY - rect.top))
    );
    this.select.setState({ draggedValue: source });
  };

  private accepts(event: DragEvent): boolean {
    this.validate();
    return (
      this.snapshot !== null &&
      this.select.isValueSortable() &&
      !!event.dataTransfer &&
      Array.from(event.dataTransfer.types).includes(dragType)
    );
  }

  private targetAt(event: DragEvent): {
    option: Option;
    position: 'before' | 'after';
  } | null {
    const container = event.currentTarget as HTMLElement;
    // Only direct tokens belong to this select (custom labels may contain a select).
    const tokens = Array.from(container.children).filter((node) =>
      node.hasAttribute('data-value-index')
    ) as HTMLElement[];
    let nearest: HTMLElement | null = null;
    let distance = Infinity;
    for (const token of tokens) {
      const rect = token.getBoundingClientRect();
      const dx = Math.max(
        rect.left - event.clientX,
        0,
        event.clientX - rect.right
      );
      const dy = Math.max(
        rect.top - event.clientY,
        0,
        event.clientY - rect.bottom
      );
      const nextDistance = dx * dx + dy * dy;
      if (nextDistance < distance) {
        nearest = token;
        distance = nextDistance;
      }
    }
    if (!nearest) return null;

    const option =
      this.select.state.value[Number(nearest.getAttribute('data-value-index'))];
    if (!option) return null;
    const rect = nearest.getBoundingClientRect();
    const before =
      event.clientY < rect.top ||
      (event.clientY <= rect.bottom &&
        (this.select.props.rtl
          ? event.clientX > rect.left + rect.width / 2
          : event.clientX < rect.left + rect.width / 2));
    return { option, position: before ? 'before' : 'after' };
  }

  onDragOver = (event: DragEvent): void => {
    if (!this.accepts(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer!.dropEffect = 'move';
    const target = this.targetAt(event);
    if (
      target &&
      (this.select.state.valueDropTarget !== target.option ||
        this.select.state.valueDropPosition !== target.position)
    ) {
      this.select.setState({
        valueDropTarget: target.option,
        valueDropPosition: target.position,
      });
    }
  };

  onDragLeave = (event: DragEvent): void => {
    const container = event.currentTarget as HTMLElement;
    if (event.relatedTarget && container.contains(event.relatedTarget as Node))
      return;
    if (this.snapshot) {
      this.select.setState({ valueDropTarget: null, valueDropPosition: null });
    }
  };

  onDrop = (event: DragEvent): void => {
    if (!this.accepts(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const target = this.targetAt(event);
    const valid = event.dataTransfer!.getData(dragType) === this.transferId;
    const { value, draggedValue } = this.select.state;
    const fromIndex = value.indexOf(draggedValue!);
    let toIndex = target
      ? value.indexOf(target.option) + (target.position === 'after' ? 1 : 0)
      : -1;
    if (toIndex > fromIndex) toIndex--;
    this.finish();
    if (valid && target) this.select.reorderValue(fromIndex, toIndex);
  };

  onDragEnd = (): void => {
    this.finish();
  };

  consumeClick(event: MouseEvent): boolean {
    if (!this.suppressClick) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  /** Called after state/props change; never reorder a stale drag snapshot. */
  validate(): void {
    if (
      (this.pending && !this.select.isValueSortable()) ||
      (this.snapshot &&
        (!this.select.isValueSortable() ||
          this.select.state.value.length !== this.snapshot.length ||
          this.select.state.value.some(
            (option, i) => option !== this.snapshot![i]
          )))
    ) {
      this.finish();
    }
  }

  private finish(): void {
    const restoreFocus = this.inputHadFocus;
    this.inputHadFocus = false;
    // Keep the focus guard armed while focus() dispatches its synchronous event.
    if (restoreFocus) this.select.focusInput();
    this.pending = false;
    this.snapshot = null;
    this.transferId = null;
    this.blockedStart = false;
    this.document?.removeEventListener('mouseup', this.onRelease);
    this.document?.removeEventListener('pointerup', this.onRelease);
    this.document?.removeEventListener('pointercancel', this.onRelease);
    this.document?.defaultView?.removeEventListener('blur', this.onWindowBlur);
    this.document = null;
    if (this.suppressClick) {
      if (this.clickTimer !== null) clearTimeout(this.clickTimer);
      this.clickTimer = setTimeout(() => {
        this.suppressClick = false;
        this.clickTimer = null;
      }, 0);
    }
    if (this.select.state.draggedValue || this.select.state.valueDropTarget) {
      this.select.setState({
        draggedValue: null,
        valueDropTarget: null,
        valueDropPosition: null,
      });
    }
  }

  dispose(): void {
    this.inputHadFocus = false;
    this.finish();
    if (this.clickTimer !== null) clearTimeout(this.clickTimer);
    this.clickTimer = null;
    this.suppressClick = false;
  }
}
