import {
  h,
  defineComponent,
  ref,
  watch,
  onMounted,
  onBeforeUnmount,
} from 'vue';
import Select, { theme } from '@cohensive/select-core';
import Props from './props';
import Container from './Container';

export default defineComponent({
  name: 'Select',

  props: Props,

  emits: ['update:modelValue'],

  setup(rawProps, { slots, emit }) {
    const resolveProps = (props: any) => {
      const nextProps: any = { ...props };
      if (nextProps.tailwind && !nextProps.theme) {
        nextProps.theme = theme;
      }
      nextProps.value = nextProps.modelValue;
      return nextProps;
    };

    let currentProps = resolveProps(rawProps);
    const select = new Select(currentProps);
    const state = ref(select.state);
    const updateState = () => {
      state.value = select.state;
    };
    const updateValue = (newValue: any) => emit('update:modelValue', [...newValue]);
    select.on('state-updated', updateState);
    select.on('change', updateValue);

    let scrollDocument: Document | null = null;
    const syncScrollListener = () => {
      if (!scrollDocument) return;
      scrollDocument.removeEventListener('scroll', select.onScroll, true);
      if (select.props.closeMenuOnScroll) {
        scrollDocument.addEventListener('scroll', select.onScroll, true);
      }
    };

    // Watch for changes in props and update the select instance accordingly
    watch(
      () => rawProps,
      (newProps) => {
        const nextProps = resolveProps(newProps);
        const changedProps: any = {};

        Object.keys(nextProps).forEach((key) => {
          if (nextProps[key] !== currentProps[key]) {
            changedProps[key] = nextProps[key];
          }
        });

        currentProps = nextProps;

        if (Object.keys(changedProps).length) {
          select.setProps(changedProps);
          if ('closeMenuOnScroll' in changedProps) syncScrollListener();
        }
      },
      { deep: true, immediate: true }
    );

    onMounted(() => {
      select.startListeningComposition();
      select.startListeningToTouch();
      scrollDocument = select.inputRef?.ownerDocument || document;
      syncScrollListener();

      if (select.props.autoFocus) {
        select.focusInput();
      }
    });

    onBeforeUnmount(() => {
      scrollDocument?.removeEventListener('scroll', select.onScroll, true);
      scrollDocument = null;
      select.off('state-updated', updateState);
      select.off('change', updateValue);
      select.dispose();
    });

    return () =>
      h(Container, {
        select: select as Select,
        state: state.value,
        slots,
      });
  },
});
