import { CreateElement, VNode } from 'vue';
import { renderCross, renderDragHandle } from './Indicators';
import { ValueProps } from './types';

export default {
  name: 'Value',

  functional: true,

  render(h: CreateElement, { props }: { props: ValueProps }): VNode {
    const { select, slots, option, id } = props;
    const { multiple, showDragHandle } = select.props;
    const sortable = select.isValueSortable();
    const dragging = sortable && select.state.draggedValue !== null &&
      select.getOptionValue(select.state.draggedValue) === select.getOptionValue(option);
    const dropPosition = sortable && select.state.valueDropTarget !== null &&
      select.getOptionValue(select.state.valueDropTarget) === select.getOptionValue(option)
      ? select.state.valueDropPosition : null;
    const themeClassName = multiple ? 'multipleValue' : 'value';
    const className = multiple ? 'multiple-value' : 'value';
    const isFocused = select.getFocusedValues().indexOf(option.value) >= 0;

    let classes = [
      select.getThemeClass(themeClassName, {value: option, focused: isFocused, sortable, dragging, dropPosition}),
      select.getClass(className),
    ];

    if (multiple && isFocused) {
      classes.push(select.getClass('multiple-value--is-focused'));
    }
    if (sortable && !showDragHandle) classes.push(select.getClass('multiple-value--is-sortable'));
    if (dragging) classes.push(select.getClass('multiple-value--is-dragging'));
    if (dropPosition) classes.push(select.getClass(`multiple-value--drop-${dropPosition}`));

    let label = slots['value-label']
      ? slots['value-label']({props})
      : select.formatOptionLabel(option, 'control');

    let remove = slots['value-remove']
      ? slots['value-remove']({props})
      : renderCross(h, 14);

    let dragHandle = null;
    if (sortable && showDragHandle) {
      dragHandle = slots['value-drag-handle']
        ? slots['value-drag-handle']({props})
        : select.props.dragHandle
          ? select.props.dragHandle(props)
          : renderDragHandle(h, 14);
    }

    if (multiple) {
      return h(
        'div',
        {
          key: `value-${select.getOptionValue(option)}`,
          class: classes,
          attrs: {
            'data-value-index': id,
            draggable: sortable && !showDragHandle,
          },
          on: {
            pointerdown: select.valueDrag.prepare,
            dragstart(e: DragEvent) {
              select.valueDrag.onDragStart(e, option);
            },
            dragend: select.valueDrag.onDragEnd,
            mousedown(e: MouseEvent) {
              select.onValueMouseDown(e, option);
            },

            click(e: MouseEvent) {
              if (select.state.isDisabled || select.valueDrag.consumeClick(e)) return;
              select.focusValue(option, e.shiftKey, e.ctrlKey || e.shiftKey);
            }
          }
        },
        [
          sortable && showDragHandle ? h(
            'span',
            {
              attrs: {
                draggable: true,
                'data-value-drag-handle': '',
                'aria-hidden': 'true',
              },
              class: [
                select.getThemeClass('valueDragHandle', {value: option, focused: isFocused, dragging}),
                select.getClass('value-drag-handle'),
              ],
            },
            [dragHandle]
          ) : null,
          h(
            'div',
            {
              class: [
                select.getThemeClass('multipleValueLabel', {value: option, sortable}),
                select.getClass('multiple-value-label'),
                sortable ? select.getClass('multiple-value-label--is-sortable') : null,
              ]
            },
            [label]
          ),
          h(
            'button',
            {
              attrs: { type: 'button', draggable: false, disabled: select.state.isDisabled },
              class: [
                select.getThemeClass('multipleValueRemove', {value: option}),
                select.getClass('multiple-value-remove'),
              ],
              on: {
                click(e: MouseEvent) {
                  e.stopPropagation();
                  if (!select.state.isDisabled && !select.valueDrag.consumeClick(e)) select.removeValue(option);
                }
              }
            },
            [remove]
          ),
        ]
      );
    }

    return h(
      'div',
      {
        key: id,
        class: classes,
      },
      [label]
    );
  }
};
