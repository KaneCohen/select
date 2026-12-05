import { h, VNode } from 'vue';
import { CommonProps } from './types';
import Control from './Control';
import Menu from './Menu';

export default function Container(props: CommonProps) {
  const { select } = props;
  const options = select.getSelectOptions();

  const children: VNode[] = [
    h(Control, props),
  ];

  if (select.state.isOpen) {
     children.push(h(Menu, {...props, options}));
  }

  const { name, multiple } = select.props;
  if (name) {
    const values = select.getValue();
    const submitted = multiple ? values : values.slice(0, 1);
    const fieldValues = submitted.length
      ? submitted.map((option) => String(select.getOptionValue(option) ?? ''))
      : [''];
    fieldValues.forEach((value) => {
      children.push(h('input', {
        type: 'hidden', name, value, disabled: select.state.isDisabled,
      }));
    });
  }

  return h(
    'div',
    {
      class: [select.getThemeClass('container'), select.getClass('container')],
    },
    children
  );
}
