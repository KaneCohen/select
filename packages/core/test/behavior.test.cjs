const { test } = require('node:test');
const assert = require('node:assert/strict');
const Select = require('../dist/cohensive-select-core.cjs.js').default;
const options = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Banana' },
];
const flush = () => new Promise(setImmediate);
const type = (select, value) => select.handleInputChange({ currentTarget: { value } });

function scrollSelect(props = {}) {
  const doc = { documentElement: {}, body: {}, defaultView: {} };
  const select = new Select({ options, ...props });
  select.setControlRef({ ownerDocument: doc });
  select.open();
  return { select, doc };
}

test('page scrolling closes once through core, with or without a callback', () => {
  for (const target of ['document', 'documentElement', 'body', 'defaultView']) {
    let closes = 0;
    const { select, doc } = scrollSelect({ closeMenuOnScroll: true, onMenuClose: () => closes++ });
    const event = { target: target === 'document' ? doc : doc[target] };
    select.onScroll(event);
    select.onScroll(event);
    assert.equal(select.state.isOpen, false);
    assert.equal(closes, 1);
    select.dispose();
  }
  const { select, doc } = scrollSelect({ closeMenuOnScroll: true });
  assert.doesNotThrow(() => select.onScroll({ target: doc }));
  assert.equal(select.state.isOpen, false);
  select.dispose();
});

test('scroll settings distinguish page, menu, custom predicates, and controlled state', () => {
  const { select, doc } = scrollSelect({ closeMenuOnScroll: false });
  select.onScroll({ target: doc });
  assert.equal(select.state.isOpen, true);
  select.setProps({ closeMenuOnScroll: true });
  const menu = {};
  select.onScroll({ target: menu });
  assert.equal(select.state.isOpen, true);
  select.setProps({ closeMenuOnScroll: (event) => event.target === menu });
  select.onScroll({ target: doc });
  assert.equal(select.state.isOpen, true);
  select.onScroll({ target: menu });
  assert.equal(select.state.isOpen, false);
  let requested = 0;
  select.setProps({ open: true, closeMenuOnScroll: true, onMenuClose: () => requested++ });
  select.onScroll({ target: doc });
  assert.equal(requested, 1);
  assert.equal(select.state.isOpen, true);
  select.dispose();
});

test('disabled state blocks user interaction and updates when props change', () => {
  const select = new Select({ options, value: [options[0]], multiple: true, sortable: true, disabeld: true, open: true });
  let changes = 0;
  select.on('change', () => changes++);
  const event = { code: 'ArrowDown', currentTarget: { value: '' } };
  select.onControlMouseDown(event);
  select.onDropdownIndicatorMouseDown(event);
  select.onClearIndicatorMouseDown(event);
  select.onKeyDown(event);
  select.onInputFocus(event);
  select.focusValue(options[0]);
  select.pasteValue(event);
  select.selectOption(options[1]);
  select.reorderValue(0, 1);
  select.open();
  assert.equal(select.state.isDisabled, true);
  assert.equal(select.state.isOpen, false);
  assert.equal(changes, 0);
  assert.deepEqual(select.state.value, [options[0]]);
  assert.deepEqual(select.state.focusedValue, []);
  select.setProps({ disabeld: false, open: undefined });
  select.open();
  assert.equal(select.state.isOpen, true);
  let blurred = 0;
  select.setInputRef({ blur: () => blurred++ });
  select.setProps({ disabeld: true });
  assert.equal(blurred, 1);
  assert.equal(select.state.isOpen, false);
  assert.equal(select.state.isFocused, false);
  select.dispose();
});

test('search defaults to enabled and explicit opt-out preserves keyboard selection and token paste', () => {
  const select = new Select({ options, multiple: true });
  type(select, 'banana');
  assert.equal(select.state.inputValue, 'banana');
  assert.deepEqual(select.getSelectOptions().map((option) => option.value), ['b']);
  select.setInputValue('');
  select.close();
  select.setProps({ searchable: false });
  const input = { value: 'banana' };
  select.handleInputChange({ currentTarget: input });
  assert.equal(input.value, '');
  assert.equal(select.state.inputValue, '');
  select.open();
  select.onKeyDown({ code: 'Enter', currentTarget: input, preventDefault() {} });
  assert.deepEqual(select.getValue(), [options[0]]);
  select.pasteValue({ clipboardData: { getData: () => 'Banana' }, preventDefault() {} });
  assert.deepEqual(select.getValue(), options);
  select.setProps({ searchable: true });
  type(select, 'banana');
  assert.equal(select.state.inputValue, 'banana');
  select.dispose();
});

test('fallback async loader sends query parameters, preserves URL/options, and attaches cancellation', async (t) => {
  const requests = [];
  t.mock.method(global, 'fetch', async (url, init) => {
    requests.push({ url: new URL(url), init });
    return { json: async () => options };
  });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const select = new Select({
    async: true, loadOptions: undefined,
    asyncOptions: {
      delay: 10, url: 'https://example.test/options?existing=yes&q=old',
      queryParam: 'q', params: { category: 'fruit' },
      requestOptions: { method: 'POST', headers: { 'X-Test': 'yes' } },
    },
  });
  type(select, 'apple');
  t.mock.timers.tick(10);
  await flush();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.searchParams.get('q'), 'apple');
  assert.equal(requests[0].url.searchParams.get('existing'), 'yes');
  assert.equal(requests[0].url.searchParams.get('category'), 'fruit');
  assert.equal(requests[0].init.method, 'POST');
  assert.deepEqual(requests[0].init.headers, { 'X-Test': 'yes' });
  assert.equal(requests[0].init.signal, select.abortController.signal);
  assert.deepEqual(select.state.options, options);
  assert.equal(select.state.isLoading, false);
  select.dispose();
  assert.equal(requests[0].init.signal.aborted, true);
});

for (const mode of ['promise', 'callback']) {
  test(`${mode} async results cannot replace newer results or clear newer loading state`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const requests = [];
    const select = new Select({
      async: true, searchable: true, asyncOptions: { delay: 10 },
      loadOptions(query, props, controller, callback) {
        let resolve;
        const promise = new Promise((done) => { resolve = done; });
        requests.push({ query, controller, resolve: mode === 'promise' ? resolve : callback });
        return mode === 'promise' ? promise : undefined;
      },
    });
    type(select, 'apple');
    t.mock.timers.tick(10);
    type(select, 'banana');
    assert.equal(requests[0].controller.signal.aborted, true);
    t.mock.timers.tick(10);
    requests[0].resolve([options[0]]);
    await flush();
    assert.deepEqual(select.state.options, []);
    assert.equal(select.state.isLoading, true);
    requests[1].resolve([options[1]]);
    await flush();
    assert.deepEqual(select.state.options, [options[1]]);
    assert.equal(select.state.isLoading, false);
    type(select, 'apple');
    t.mock.timers.tick(10);
    requests[0].resolve([options[0]]);
    await flush();
    assert.equal(select.state.isLoading, true);
    requests[2].resolve([options[0]]);
    await flush();
    assert.deepEqual(select.state.options, [options[0]]);
    select.dispose();
  });
}

for (const name of ['AbortError', 'CanceledError']) {
  test(`${name} is ignored and loading clears`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const select = new Select({
      async: true, searchable: true, asyncOptions: { delay: 10 },
      loadOptions: () => Promise.reject(Object.assign(new Error('cancelled'), { name })),
    });
    type(select, 'apple');
    t.mock.timers.tick(10);
    await flush();
    assert.equal(select.state.isLoading, false);
    select.dispose();
  });
}

test('clearing, shortening, disabling, and disposing cancel pending or active work', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const select = new Select({
    async: true, searchable: true, minInputLength: 2, asyncOptions: { delay: 10 },
    loadOptions(query, props, controller, callback) { requests.push({ controller, callback }); },
  });
  type(select, 'apple');
  type(select, 'a');
  t.mock.timers.tick(10);
  assert.equal(requests.length, 0);
  type(select, 'apple');
  t.mock.timers.tick(10);
  type(select, '');
  assert.equal(requests[0].controller.signal.aborted, true);
  requests[0].callback(options);
  assert.deepEqual(select.state.options, []);
  type(select, 'banana');
  t.mock.timers.tick(10);
  select.setProps({ disabeld: true });
  assert.equal(requests[1].controller.signal.aborted, true);
  select.setProps({ disabeld: false });
  type(select, 'apple');
  t.mock.timers.tick(10);
  select.on('change', () => {});
  select.on('state-updated', () => {});
  select.dispose();
  select.dispose();
  const state = select.state;
  assert.equal(requests[2].controller.signal.aborted, true);
  requests[2].callback(options);
  await flush();
  assert.equal(select.state, state);
  assert.equal(select.listenerCount('change'), 0);
  assert.equal(select.listenerCount('state-updated'), 0);
  assert.equal(select.inputRef, null);
  const pending = new Select({ async: true, searchable: true, loadOptions: () => assert.fail('disposed debounce ran') });
  type(pending, 'apple');
  pending.dispose();
  t.mock.timers.tick(1000);
});

test('async search uses normalized input and debounces quick query changes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const queries = [];
  const select = new Select({
    async: true, searchable: true, asyncOptions: { delay: 10 },
    onInputChange: (input) => input.trim().toLowerCase(),
    loadOptions(input, props, controller, callback) { queries.push(input); callback(options); },
  });
  type(select, ' A ');
  t.mock.timers.tick(5);
  type(select, ' APPLE ');
  t.mock.timers.tick(5);
  assert.deepEqual(queries, []);
  t.mock.timers.tick(5);
  assert.deepEqual(queries, ['apple']);
  assert.deepEqual(select.state.options, options);
  select.dispose();
});

test('a previous promise for the same query cannot overwrite its replacement', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const select = new Select({
    async: true, searchable: true, asyncOptions: { delay: 10 },
    loadOptions: () => new Promise((resolve) => requests.push(resolve)),
  });
  type(select, 'apple');
  t.mock.timers.tick(10);
  type(select, 'banana');
  type(select, 'apple');
  t.mock.timers.tick(10);
  requests[0]([options[0]]);
  await flush();
  assert.deepEqual(select.state.options, []);
  assert.equal(select.state.isLoading, true);
  requests[1]([options[1]]);
  await flush();
  assert.deepEqual(select.state.options, [options[1]]);
  select.dispose();
});

test('cached queries cancel active loads, and disabling caching forces a new request', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const select = new Select({
    async: true, searchable: true, asyncOptions: { delay: 10 },
    loadOptions(query, props, controller, callback) { requests.push({ query, controller, callback }); },
  });
  type(select, 'apple');
  t.mock.timers.tick(10);
  requests[0].callback([options[0]]);
  type(select, 'banana');
  t.mock.timers.tick(10);
  type(select, 'apple');
  assert.equal(requests[1].controller.signal.aborted, true);
  assert.deepEqual(select.state.options, [options[0]]);
  requests[1].callback([options[1]]);
  assert.deepEqual(select.state.options, [options[0]]);
  assert.equal(select.state.isLoading, false);
  select.setProps({ cacheOptions: false });
  type(select, 'apple');
  t.mock.timers.tick(10);
  assert.equal(requests.length, 3);
  select.dispose();
});

test('partial async configuration updates preserve defaults and cancel obsolete work', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const requests = [];
  const select = new Select({
    async: true, searchable: true, asyncOptions: { delay: 10, url: 'https://example.test/' },
    loadOptions(query, props, controller) { requests.push(controller); },
  });
  type(select, 'apple');
  t.mock.timers.tick(10);
  select.setProps({ asyncOptions: { delay: 20 } });
  assert.equal(select.props.asyncOptions.url, 'https://example.test/');
  assert.equal(select.props.asyncOptions.queryParam, 'q');
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(select.state.isLoading, false);
  type(select, 'banana');
  t.mock.timers.tick(10);
  assert.equal(requests.length, 1);
  t.mock.timers.tick(10);
  assert.equal(requests.length, 2);
  select.setInputValue('apple');
  assert.equal(requests[1].signal.aborted, true);
  assert.equal(select.state.isLoading, false);
  select.dispose();
});


test('loader replacement preserves a queued search and uses the latest function', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  const select = new Select({
    async: true, asyncOptions: { delay: 10 },
    loadOptions: async () => { calls.push('initial'); return []; },
  });
  t.after(() => select.dispose());
  type(select, 'apple');
  t.mock.timers.tick(5);
  select.setProps({ loadOptions: async () => { calls.push('replacement'); return options; } });
  assert.equal(select.state.isLoading, true);
  t.mock.timers.tick(5);
  await flush();
  assert.deepEqual(calls, ['replacement']);
  assert.deepEqual(select.state.options, options);
  assert.equal(select.state.isLoading, false);
});

test('loader replacement preserves an active request and applies to the next query', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let resolve;
  let controller;
  const nextQueries = [];
  const select = new Select({
    async: true, asyncOptions: { delay: 10 },
    loadOptions(query, props, currentController) {
      controller = currentController;
      return new Promise((done) => { resolve = done; });
    },
  });
  t.after(() => select.dispose());
  type(select, 'apple');
  t.mock.timers.tick(10);
  select.setProps({ loadOptions: async (query) => { nextQueries.push(query); return [options[1]]; } });
  assert.equal(controller.signal.aborted, false);
  assert.equal(select.state.isLoading, true);
  resolve([options[0]]);
  await flush();
  assert.deepEqual(select.state.options, [options[0]]);
  type(select, 'banana');
  assert.equal(controller.signal.aborted, true);
  t.mock.timers.tick(10);
  await flush();
  assert.deepEqual(nextQueries, ['banana']);
  assert.deepEqual(select.state.options, [options[1]]);
});
