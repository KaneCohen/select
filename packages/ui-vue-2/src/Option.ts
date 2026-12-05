import { SelectOption } from '@cohensive/select-core/types';
import Vue, { CreateElement, PropType, VNode } from 'vue';

export default Vue.extend({
  name: 'Option',

  props: {
    getClass: {
      type: Function,
      required: true
    },
    getThemeClass: {
      type: Function,
      required: true
    },
    formatOptionLabel: {
      type: Function,
      required: true
    },
    onOptionHover: {
      type: Function as PropType<() => void>,
      required: true
    },
    selectOption: {
      type: Function as PropType<() => void>,
      required: true
    },
    setFocusedOptionRef: {
      type: Function as PropType<(el: HTMLDivElement) => void>,
      required: true
    },
    slots: {
      type: Object,
      required: true,
    },
    option: {
      type: Object as PropType<SelectOption>,
      required: true
    },
    selected: {
      type: Boolean,
      required: true
    },
    focused: {
      type: Boolean,
      required: true
    },
    id: {
      type: String,
      required: true
    }
  },

  mounted() {
    if (this.$props.focused) {
      this.$props.setFocusedOptionRef(this.$el);
    }
  },

  updated() {
    if (this.$props.focused) {
      this.$props.setFocusedOptionRef(this.$el);
    }
  },

  render(h: CreateElement): VNode {
    const {
      getClass,
      getThemeClass,
      onOptionHover,
      selectOption,
      formatOptionLabel,
      option,
      selected,
      focused,
      id
    } = this.$props;
    const classes: string[] = [
      getThemeClass('option', { option, selected, focused }),
      getClass('option'),
    ];

    if (option.disabled) {
      classes.push(getClass('option--is-disabled'));
    }

    if (focused) {
      classes.push(getClass('option--is-focused'));
    }

    const events: { [name: string]: () => void } = {};
    if (!option.disabled) {
      events.click = selectOption;
      events.mousemove = onOptionHover;
      events.mouseover = onOptionHover;
    }

    let child = this.slots['option-label']
      ? this.slots['option-label']({ props: this.$props })
      : formatOptionLabel();

    return h(
      'div',
      {
        class: [...classes].filter((v: string) => v.length),
        attrs: {
          id,
          tabIndex: -1,
        },
        on: events,
      },
      [child]
    );
  }
});
