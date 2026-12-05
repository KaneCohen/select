import Vue, { CreateElement, VNode } from 'vue';
import Select, { theme } from '@cohensive/select-core';
import Props from './props';
import Container from './Container';

export default Vue.extend({
  name: 'Select',

  props: Props,

  data() {
    let props: any = {...this.$props};
    if (props.tailwind && !props.theme) {
      props.theme = theme;
    }
    return {
      select: new Select(props)
    };
  },

  methods: {
    syncScrollListener() {
      const doc = this.select.inputRef?.ownerDocument;
      if (!doc) return;
      doc.removeEventListener('scroll', this.select.onScroll, true);
      if (this.select.props.closeMenuOnScroll) {
        doc.addEventListener('scroll', this.select.onScroll, true);
      }
    },
  },

  watch: {
    $props: {
      handler() {
        let props: any = {...this.$props};
        if (props.tailwind && !props.theme) {
          props.theme = theme;
        }
        // The deep watcher sends all props, including an unchanged, uncontrolled
        // inputValue. Do not clear the user's search when only value/order changes.
        if (props.inputValue === this.select.props.inputValue) {
          delete props.inputValue;
        }
        this.select.setProps(props);
        this.syncScrollListener();
      },
      deep: true,
      immediate: true,
    },
  },

  mounted() {
    const select = this.select;
    select.startListeningComposition();
    select.startListeningToTouch();

    select.on('change', (newValue: any) => {
      this.$emit('update:value', [...newValue]);
    });

    this.syncScrollListener();

    if (select.props.autoFocus) {
      select.focusInput();
    }
  },

  beforeDestroy() {
    const select = this.select;
    select.inputRef?.ownerDocument.removeEventListener('scroll', select.onScroll, true);
    select.dispose();
  },

  render(h: CreateElement): VNode {
    return h(Container, {
      props: {
        select: this.select,
        state: this.select.state,
        slots: this.$scopedSlots
      }
    });
  }
});
