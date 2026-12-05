const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { JSDOM } = require('jsdom');

module.exports = function testVue(version) {
  // Each package runs in its own Node test process with its own Vue runtime.
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'https://example.test/', pretendToBeVisual: true,
  });
  for (const key of ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'SVGElement', 'getComputedStyle']) {
    Object.defineProperty(global, key, { configurable: true, value: dom.window[key] });
  }
  after(() => dom.window.close());
  const packageDir = path.resolve(__dirname, `../packages/ui-vue-${version}`);
  const Vue = require(require.resolve('vue', { paths: [packageDir] }));
  if (version === 2) {
    Vue.config.productionTip = false;
    Vue.config.devtools = false;
  }
  // Capture the engine without adding a test-only API to either component.
  const core = require('@cohensive/select-core');
  const CoreSelect = core.default;
  const instances = [];
  core.default = class extends CoreSelect {
    constructor(props) { super(props); instances.push(this); }
  };
  const { Select } = require(packageDir);
  if (version === 2) Vue.config.errorHandler = (error) => { throw error; };
  const options = [
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana' },
  ];
  const nextTick = async () => { await Vue.nextTick(); await Vue.nextTick(); };
  const wait = () => new Promise(setImmediate);
  function mount(t, props = {}, resolveProps = (props) => props) {
    const form = document.createElement('form');
    document.body.appendChild(form);
    const changes = [];
    const state = version === 2 ? Vue.observable({ props }) : Vue.reactive({ props });
    let root;
    let destroy;
    if (version === 2) {
      const target = document.createElement('div');
      form.appendChild(target);
      root = new Vue({
        render(h) { return h(Select, { props: resolveProps(state.props), on: { 'update:value': (value) => changes.push(value) } }); },
      }).$mount(target);
      destroy = () => { root.$destroy(); root.$el.remove(); };
    } else {
      root = Vue.createApp({
        setup() { return () => Vue.h(Select, { ...resolveProps(state.props), 'onUpdate:modelValue': (value) => changes.push(value) }); },
      });
      root.mount(form);
      destroy = () => root.unmount();
    }
    let removed = false;
    const unmount = () => {
      if (removed) return;
      removed = true;
      destroy();
      form.remove();
    };
    t.after(unmount);
    return {
      form, changes, unmount, select: instances.at(-1),
      input: () => form.querySelector('input:not([type="hidden"])'),
      update: async (patch) => {
        for (const [key, value] of Object.entries(patch)) {
          if (version === 2) Vue.set(state.props, key, value);
          else state.props[key] = value;
        }
        await nextTick();
      },
      entries: () => [...new dom.window.FormData(form).entries()],
    };
  }
  const type = (input, value) => {
    input.value = value;
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  };
  const key = (input, code) => input.dispatchEvent(new dom.window.KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
  const mouse = (element, kind = 'mousedown') => element.dispatchEvent(new dom.window.MouseEvent(kind, { button: 0, bubbles: true, cancelable: true }));

  test(`Vue ${version}: input attributes, labels, search toggling, and keyboard selection`, async (t) => {
    const f = mount(t, { options, inputId: 'fruit', tabIndex: '-1', inputType: 'search' });
    const label = document.createElement('label');
    label.htmlFor = 'fruit';
    f.form.appendChild(label);
    assert.equal(label.control, f.input());
    assert.equal(f.input().type, 'search');
    assert.equal(f.input().tabIndex, -1);
    assert.equal(f.input().readOnly, false);
    await f.update({ searchable: false });
    assert.equal(f.input().readOnly, true);
    type(f.input(), 'Banana');
    assert.equal(f.select.state.inputValue, '');
    assert.equal(f.input().value, '');
    key(f.input(), 'ArrowDown');
    await nextTick();
    key(f.input(), 'Enter');
    await nextTick();
    assert.deepEqual(f.changes.at(-1).map((option) => option.value), ['a']);
    await f.update({ searchable: true, tabIndex: '2', inputId: 'fruit-new' });
    assert.equal(f.input().id, 'fruit-new');
    assert.equal(f.input().tabIndex, 2);
    assert.equal(f.input().readOnly, false);
    type(f.input(), 'Banana');
    await nextTick();
    assert.equal(f.select.state.inputValue, 'Banana');
    assert.equal(f.form.querySelectorAll('.vue-select__option').length, 1);
    assert.ok(f.select.focusedOptionRef === f.form.querySelector('.vue-select__option'));
    await f.update({ searchable: false });
    assert.equal(f.input().readOnly, true);
    type(f.input(), 'Apple');
    assert.equal(f.input().value, 'Banana');
  });

  test(`Vue ${version}: autofocus updates rendered state and respects disabled controls`, async (t) => {
    const f = mount(t, { options, autoFocus: true, openMenuOnFocus: true });
    await nextTick();
    assert.ok(document.activeElement === f.input());
    assert.equal(f.select.state.isFocused, true);
    assert.equal(f.form.querySelectorAll('.vue-select__option').length, 2);
    f.unmount();
    const disabled = mount(t, { options, autoFocus: true, openMenuOnFocus: true, disabeld: true });
    await nextTick();
    assert.ok(document.activeElement !== disabled.input());
    assert.equal(disabled.select.state.isOpen, false);
  });

  test(`Vue ${version}: menu options respond to pointer hover and click`, async (t) => {
    const f = mount(t, { options });
    key(f.input(), 'ArrowDown');
    await nextTick();
    const rows = f.form.querySelectorAll('.vue-select__option');
    mouse(rows[1], 'mouseover');
    await nextTick();
    // Mouse movement re-enables hover after keyboard navigation.
    mouse(f.form.querySelector('.vue-select__menu'), 'mousemove');
    mouse(rows[1], 'mouseover');
    await nextTick();
    assert.equal(f.select.getFocusedOption().value, 'b');
    mouse(rows[1], 'click');
    await nextTick();
    assert.deepEqual(f.changes.at(-1).map((option) => option.value), ['b']);
    assert.equal(f.select.state.isOpen, false);
  });

  test(`Vue ${version}: disabled controls cannot focus, open, clear, remove, or select`, async (t) => {
    const valueProp = version === 2 ? 'value' : 'modelValue';
    const f = mount(t, { options, [valueProp]: options, multiple: true, sortable: true, searchable: true, disabeld: true });
    assert.equal(f.input().disabled, true);
    for (const button of f.form.querySelectorAll('button')) assert.equal(button.disabled, true);
    for (const indicator of f.form.querySelectorAll('.vue-select__clear-indicator, .vue-select__dropdown-indicator')) {
      assert.equal(indicator.tabIndex, -1);
      mouse(indicator);
    }
    f.input().focus();
    assert.notEqual(document.activeElement, f.input());
    mouse(f.form.querySelector('.vue-select__control'));
    type(f.input(), 'changed');
    key(f.input(), 'ArrowDown');
    mouse(f.form.querySelector('button'), 'click');
    mouse(f.form.querySelector('.vue-select__multiple-value'), 'click');
    await nextTick();
    assert.equal(f.select.state.isOpen, false);
    assert.equal(f.select.state.inputValue, '');
    assert.equal(f.select.isValueSortable(), false);
    assert.equal(f.changes.length, 0);
    assert.equal(f.select.getValue().length, 2);
    await f.update({ disabeld: false });
    assert.equal(f.input().disabled, false);
    f.input().focus();
    key(f.input(), 'ArrowDown');
    await nextTick();
    assert.equal(f.select.state.isOpen, true);
    await f.update({ disabeld: true });
    assert.equal(f.input().disabled, true);
    assert.equal(f.select.state.isOpen, false);
    assert.notEqual(document.activeElement, f.input());
    assert.equal(f.form.querySelector('.vue-select__menu'), null);
  });

  test(`Vue ${version}: form fields track selection, order, custom accessors, clearing, and names`, async (t) => {
    const valueProp = version === 2 ? 'value' : 'modelValue';
    const f = mount(t, { options, [valueProp]: options, multiple: true, sortable: true, name: 'fruit', getOptionValue: (option) => `id:${option.value}` });
    assert.deepEqual(f.entries(), [['fruit', 'id:a'], ['fruit', 'id:b']]);
    f.select.reorderValue(0, 1);
    await nextTick();
    assert.deepEqual(f.entries(), [['fruit', 'id:b'], ['fruit', 'id:a']]);
    mouse(f.form.querySelector('button'), 'click');
    await nextTick();
    assert.deepEqual(f.entries(), [['fruit', 'id:a']]);
    mouse(f.form.querySelector('.vue-select__clear-indicator'));
    await nextTick();
    assert.deepEqual(f.entries(), [['fruit', '']]);
    await f.update({ [valueProp]: [options[1]], multiple: false });
    assert.deepEqual(f.entries(), [['fruit', 'id:b']]);
    await f.update({ disabeld: true });
    assert.deepEqual(f.entries(), []);
    await f.update({ disabeld: false, name: 'fruit[]' });
    assert.deepEqual(f.entries(), [['fruit[]', 'id:b']]);
    await f.update({ name: undefined });
    assert.equal(f.form.querySelectorAll('input[type="hidden"]').length, 0);
    assert.deepEqual(f.entries(), []);
  });

  test(`Vue ${version}: scroll configuration updates and teardown removes every engine listener`, async (t) => {
    const active = new Map();
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    const tracked = new Set(['scroll', 'compositionstart', 'compositionend', 'touchstart', 'touchmove', 'touchend']);
    t.mock.method(document, 'addEventListener', (kind, handler, capture) => {
      if (tracked.has(kind)) {
        if (!active.has(kind)) active.set(kind, new Set());
        active.get(kind).add(handler);
      }
      add(kind, handler, capture);
    });
    t.mock.method(document, 'removeEventListener', (kind, handler, capture) => {
      if (tracked.has(kind)) active.get(kind)?.delete(handler);
      remove(kind, handler, capture);
    });
    let closes = 0;
    for (let i = 0; i < 3; i++) {
      const f = mount(t, { options, onMenuClose: () => closes++ });
      assert.equal(active.get('scroll')?.size || 0, 0);
      await f.update({ closeMenuOnScroll: true });
      assert.equal(active.get('scroll').size, 1);
      key(f.input(), 'ArrowDown');
      await nextTick();
      f.form.querySelector('.vue-select__menu').dispatchEvent(new dom.window.Event('scroll'));
      assert.equal(f.select.state.isOpen, true);
      document.dispatchEvent(new dom.window.Event('scroll'));
      await nextTick();
      assert.equal(f.select.state.isOpen, false);
      await f.update({ closeMenuOnScroll: false });
      assert.equal(active.get('scroll').size, 0);
      await f.update({ closeMenuOnScroll: () => true });
      key(f.input(), 'ArrowDown');
      await nextTick();
      f.form.querySelector('.vue-select__menu').dispatchEvent(new dom.window.Event('scroll'));
      await nextTick();
      assert.equal(f.select.state.isOpen, false);
      f.unmount();
      for (const handlers of active.values()) assert.equal(handlers.size, 0);
      assert.equal(f.select.listenerCount('change'), 0);
      assert.equal(f.select.listenerCount('state-updated'), 0);
    }
    const before = closes;
    document.dispatchEvent(new dom.window.Event('scroll'));
    assert.equal(closes, before);
  });

  test(`Vue ${version}: inline loaders survive controlled-input and active-request rerenders`, async (t) => {
    const state = version === 2
      ? Vue.observable({ query: '', revision: 0 })
      : Vue.reactive({ query: '', revision: 0 });
    const requests = [];
    const load = (query, props, controller) => new Promise((resolve) => {
      requests.push({ query, controller, resolve });
    });
    const f = mount(t, {}, () => ({
      async: true,
      inputValue: state.query,
      placeholder: `Choose ${state.revision}`,
      asyncOptions: { delay: 10 },
      onInputChange: (value) => { state.query = value; },
      loadOptions: (...args) => load(...args),
    }));
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const initialLoader = f.select.props.loadOptions;
    type(f.input(), 'apple');
    await nextTick();
    assert.notEqual(f.select.props.loadOptions, initialLoader);
    t.mock.timers.tick(10);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].query, 'apple');
    const wasLoading = f.select.state.isLoading;

    const activeLoader = f.select.props.loadOptions;
    state.revision++;
    await nextTick();
    assert.notEqual(f.select.props.loadOptions, activeLoader);
    assert.equal(requests[0].controller.signal.aborted, false);
    assert.equal(f.select.state.isLoading, wasLoading);
    requests[0].resolve([options[0]]);
    await wait();
    await nextTick();
    assert.equal(f.form.querySelector('.vue-select__option').textContent, 'Apple');
    assert.equal(f.select.state.isLoading, false);

    type(f.input(), 'banana');
    await nextTick();
    assert.equal(requests[0].controller.signal.aborted, true);
    t.mock.timers.tick(10);
    assert.equal(requests.length, 2);
    assert.equal(requests[1].query, 'banana');
    requests[1].resolve([options[1]]);
    await wait();
    await nextTick();
    assert.equal(f.form.querySelector('.vue-select__option').textContent, 'Banana');
  });

  test(`Vue ${version}: built-in URL loading works without a custom loader and aborts on unmount`, async (t) => {
    let request;
    let resolve;
    t.mock.method(global, 'fetch', (url, init) => {
      request = { url: new URL(url), init };
      return new Promise((done) => { resolve = done; });
    });
    const f = mount(t, { options: [], async: true, asyncOptions: { url: 'https://example.test/options', delay: 0 } });
    type(f.input(), 'apple');
    await new Promise((done) => setTimeout(done, 10));
    assert.equal(request.url.searchParams.get('q'), 'apple');
    assert.equal(request.init.signal.aborted, false);
    f.unmount();
    assert.equal(request.init.signal.aborted, true);
    const state = f.select.state;
    resolve({ json: async () => options });
    await wait();
    assert.equal(f.select.state, state);
  });

  test(`Vue ${version}: unmount cancels a debounced load`, async (t) => {
    let calls = 0;
    const f = mount(t, { async: true, searchable: true, asyncOptions: { delay: 10 }, loadOptions: () => calls++ });
    type(f.input(), 'apple');
    f.unmount();
    await new Promise((done) => setTimeout(done, 20));
    assert.equal(calls, 0);
  });
};
