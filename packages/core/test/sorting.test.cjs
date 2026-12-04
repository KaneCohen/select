const { test } = require('node:test');
const assert = require('node:assert/strict');
const Select = require('../dist/cohensive-select-core.cjs.js').default;

const options = () =>
  ['a', 'b', 'c', 'd'].map((value) => ({ value, label: value }));
const values = (select) => select.state.value.map((option) => option.value);

test('configuration-only prop changes notify renderers without changing values', () => {
  const select = new Select({
    multiple: true,
    value: options(),
    inputValue: 'query',
  });
  let updates = 0;
  select.on('state-updated', () => updates++);
  select.setProps({ sortable: true });
  assert.equal(updates, 1);
  assert.equal(select.isValueSortable(), true);
  assert.equal(select.state.inputValue, 'query');
  assert.deepEqual(values(select), ['a', 'b', 'c', 'd']);
});

test('sorting is opt-in, multiple-only, and disabled with the control', () => {
  assert.equal(new Select().props.sortable, false);
  assert.equal(new Select().props.showDragHandle, true);
  assert.equal(new Select().props.dragHandle, null);
  for (const props of [
    {},
    { sortable: true },
    { multiple: true },
    { multiple: true, sortable: true, disabeld: true },
  ]) {
    const select = new Select({ value: options(), ...props });
    select.reorderValue(0, 3);
    assert.deepEqual(values(select), ['a', 'b', 'c', 'd']);
  }
});

test('reorder copies the array, preserves objects and focus, and emits once', () => {
  const value = options();
  const select = new Select({
    multiple: true,
    sortable: true,
    value,
    inputValue: 'query',
    open: true,
  });
  const original = select.state.value;
  select.setState({ focusedValue: [value[0], value[2]], inputIsHidden: true });
  const changes = [];
  const inputChanges = [];
  select.on('change', (...args) => changes.push(args));
  select.on('input-change', (...args) => inputChanges.push(args));
  select.reorderValue(0, 3);
  assert.deepEqual(values(select), ['b', 'c', 'd', 'a']);
  assert.deepEqual(original, value);
  assert.notEqual(select.state.value, original);
  assert.equal(select.state.value[3], value[0]);
  assert.deepEqual(select.state.focusedValue, [value[2], value[0]]);
  assert.equal(select.state.inputValue, 'query');
  assert.equal(select.state.isOpen, true);
  assert.equal(select.state.inputIsHidden, true);
  assert.equal(inputChanges.length, 0);
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0][1], {
    action: 'reorder-value',
    option: value[0],
    fromIndex: 0,
    toIndex: 3,
  });
  select.reorderValue(3, 0);
  assert.deepEqual(values(select), ['a', 'b', 'c', 'd']);
});

test('controlled changes use the existing callback and event contract', () => {
  let callback;
  let emitted;
  const select = new Select({
    multiple: true,
    sortable: true,
    value: options(),
    onChange: (...args) => {
      callback = args;
    },
  });
  select.on('change', (...args) => {
    emitted = args;
  });
  select.reorderValue(1, 2);
  assert.deepEqual(values(select), ['a', 'b', 'c', 'd']);
  assert.deepEqual(callback, emitted);
  assert.deepEqual(
    callback[0].map((item) => item.value),
    ['a', 'c', 'b', 'd']
  );
  select.setProps({ value: callback[0] });
  assert.deepEqual(values(select), ['a', 'c', 'b', 'd']);
});

test('no-op and invalid indices emit nothing', () => {
  const select = new Select({
    multiple: true,
    sortable: true,
    value: options(),
  });
  let changes = 0;
  select.on('change', () => changes++);
  for (const [from, to] of [
    [0, 0],
    [-1, 1],
    [1, -1],
    [4, 0],
    [0, 4],
    [0.5, 1],
    [0, NaN],
  ]) {
    select.reorderValue(from, to);
  }
  assert.equal(changes, 0);
  assert.deepEqual(values(select), ['a', 'b', 'c', 'd']);
});

function fixture(props = {}) {
  const select = new Select({
    multiple: true,
    sortable: true,
    value: options(),
    ...props,
  });
  const listeners = new Map();
  const document = {
    activeElement: null,
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };
  const tokens = select.state.value.map((_, index) => {
    const left = index * 100;
    const token = {
      ownerDocument: document,
      index,
      contains(target) {
        return target === this || target.token === this;
      },
      hasAttribute(name) {
        return name === 'data-value-index';
      },
      getAttribute() {
        return String(index);
      },
      getBoundingClientRect() {
        return {
          left,
          right: left + 90,
          top: 0,
          bottom: 30,
          width: 90,
          height: 30,
        };
      },
      closest(selector) {
        return selector.includes('button') && this.interactive ? this : null;
      },
    };
    token.handle = {
      token,
      closest(selector) {
        return selector === '[data-value-drag-handle]' ? this : null;
      },
    };
    return token;
  });
  const container = {
    children: tokens,
    contains(target) {
      return tokens.some((token) => token.contains(target));
    },
  };
  const data = new Map();
  const transfer = {
    get types() {
      return [...data.keys()];
    },
    setData(type, value) {
      data.set(type, value);
    },
    getData(type) {
      return data.get(type) || '';
    },
    setDragImage(element) {
      this.image = element;
    },
  };
  function event(
    currentTarget,
    target = currentTarget,
    clientX = 0,
    clientY = 15
  ) {
    return {
      currentTarget,
      target,
      button: 0,
      clientX,
      clientY,
      dataTransfer: transfer,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        this.stopped = true;
      },
    };
  }
  function start(index = 0) {
    const token = tokens[index];
    const target = select.props.showDragHandle ? token.handle : token;
    select.onValueMouseDown(event(token, target), select.state.value[index]);
    const drag = event(token, target);
    select.valueDrag.onDragStart(drag, select.state.value[index]);
    assert.equal(drag.defaultPrevented, undefined);
    assert.equal(transfer.image, token);
  }
  return {
    select,
    document,
    listeners,
    tokens,
    container,
    transfer,
    event,
    start,
  };
}

test('native drag previews insertion and commits only on drop', () => {
  const f = fixture();
  f.start();
  const over = f.event(f.container, f.tokens[2], 285);
  f.select.valueDrag.onDragOver(over);
  assert.equal(over.defaultPrevented, true);
  assert.equal(f.transfer.dropEffect, 'move');
  assert.deepEqual(values(f.select), ['a', 'b', 'c', 'd']);
  assert.equal(f.select.state.valueDropTarget.value, 'c');
  assert.equal(f.select.state.valueDropPosition, 'after');
  f.select.valueDrag.onDrop(over);
  assert.deepEqual(values(f.select), ['b', 'c', 'a', 'd']);
  assert.equal(f.select.state.draggedValue, null);
  assert.equal(f.listeners.size, 0);
  assert.equal(f.select.valueDrag.consumeClick(f.event(f.container)), true);
  f.select.valueDrag.dispose();
});

test('native drops support reverse movement, trailing space, RTL, and wrapped rows', () => {
  for (const [props, source, x, y, expected] of [
    [{}, 3, 5, 15, ['d', 'a', 'b', 'c']],
    [{}, 0, 450, 15, ['b', 'c', 'd', 'a']],
    [{ rtl: true }, 3, 85, 15, ['d', 'a', 'b', 'c']],
    [{}, 0, 5, 60, ['b', 'a', 'c', 'd']],
  ]) {
    const f = fixture(props);
    if (y === 60) {
      f.tokens[2].getBoundingClientRect = () => ({
        left: 0,
        right: 90,
        top: 40,
        bottom: 70,
        width: 90,
      });
      f.tokens[3].getBoundingClientRect = () => ({
        left: 100,
        right: 190,
        top: 40,
        bottom: 70,
        width: 90,
      });
    }
    f.start(source);
    f.select.valueDrag.onDrop(f.event(f.container, f.container, x, y));
    assert.deepEqual(values(f.select), expected);
    f.select.valueDrag.dispose();
  }
});

test('cancellation and stale drags never change the selected order', () => {
  for (const cancel of [
    (f) => f.select.valueDrag.onDragEnd(),
    (f) => f.select.setProps({ sortable: false }),
    (f) => f.select.setProps({ multiple: false }),
    (f) => f.select.setProps({ disabeld: true }),
    (f) => f.select.setProps({ showDragHandle: false }),
    (f) => f.select.setState({ isDisabled: true }),
    (f) => f.select.setProps({ value: options() }),
    (f) => f.select.valueDrag.dispose(),
  ]) {
    const f = fixture();
    let changes = 0;
    f.select.on('change', () => changes++);
    f.start();
    cancel(f);
    f.select.valueDrag.onDrop(f.event(f.container, f.container, 450));
    assert.equal(changes, 0);
    assert.deepEqual(values(f.select), ['a', 'b', 'c', 'd']);
    assert.equal(f.select.state.draggedValue, null);
    assert.equal(f.listeners.size, 0);
    f.select.valueDrag.dispose();
  }
});

test('external, cross-select, and invalid-transfer drops are ignored', () => {
  const source = fixture();
  const other = fixture();
  source.start();
  const external = other.event(other.container);
  external.dataTransfer = source.transfer;
  other.select.valueDrag.onDragOver(external);
  other.select.valueDrag.onDrop(external);
  assert.equal(external.defaultPrevented, undefined);
  source.transfer.setData(
    'application/x-cohensive-select-value',
    'wrong-instance'
  );
  source.select.valueDrag.onDrop(
    source.event(source.container, source.container, 450)
  );
  assert.deepEqual(values(source.select), ['a', 'b', 'c', 'd']);
  source.select.valueDrag.dispose();
  other.select.valueDrag.dispose();
});

test('a value array mutated in place also invalidates an active drag', () => {
  const f = fixture();
  let changes = 0;
  f.select.on('change', () => changes++);
  f.start();
  f.select.getValue().reverse();
  f.select.valueDrag.onDrop(f.event(f.container, f.container, 450));
  assert.equal(changes, 0);
  assert.deepEqual(values(f.select), ['d', 'c', 'b', 'a']);
  assert.equal(f.select.state.draggedValue, null);
  f.select.valueDrag.dispose();
});

test('drag focus restoration preserves search, focus selection, and menu state', () => {
  const f = fixture({ inputValue: 'query', open: true });
  f.select.setState({
    isFocused: true,
    focusedValue: [f.select.state.value[1]],
  });
  f.select.inputRef = {
    focus() {
      f.select.onInputFocus({});
    },
  };
  f.document.activeElement = f.select.inputRef;
  f.start();
  f.select.onInputBlur({});
  f.select.valueDrag.onDrop(f.event(f.container, f.container, 450));
  assert.equal(f.select.state.inputValue, 'query');
  assert.equal(f.select.state.isOpen, true);
  assert.equal(f.select.state.isFocused, true);
  assert.deepEqual(
    f.select.state.focusedValue.map((item) => item.value),
    ['b']
  );
  f.select.valueDrag.dispose();
});

test('only the configured drag surface bypasses mousedown prevention', () => {
  const f = fixture();
  const label = f.event(f.tokens[0]);
  f.select.onValueMouseDown(label, f.select.state.value[0]);
  assert.equal(label.defaultPrevented, true);
  const handle = f.event(f.tokens[0], f.tokens[0].handle);
  f.select.onValueMouseDown(handle, f.select.state.value[0]);
  assert.equal(handle.defaultPrevented, undefined);
  assert.equal(handle.stopped, true);
  f.select.valueDrag.dispose();
  f.select.setProps({ showDragHandle: false });
  f.tokens[0].interactive = true;
  const button = f.event(f.tokens[0]);
  f.select.onValueMouseDown(button, f.select.state.value[0]);
  assert.equal(button.defaultPrevented, true);
  f.tokens[0].interactive = false;
  const token = f.event(f.tokens[0]);
  f.select.onValueMouseDown(token, f.select.state.value[0]);
  assert.equal(token.defaultPrevented, undefined);
  f.select.valueDrag.dispose();
});
