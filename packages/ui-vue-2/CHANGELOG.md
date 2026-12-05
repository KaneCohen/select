# @cohensive/select-vue-2

## 0.16.2

### Patch Changes

- Update core dependency version.

## 0.16.1

### Patch Changes

- Fix scroll listener teardown and dynamic configuration in both Vue wrappers.
  Honor inputId, tabIndex, searchable, and the existing disabeld prop, and submit
  selected values through named hidden form fields.

  Enable the built-in URL loader by default, send configured query parameters and
  abort signals, and prevent cancelled async results from updating removed or
  newer controls. Add idempotent core disposal and allow partial async settings.

  Fix Vue 2 asyncOptions forwarding, option pointer events, focused-option refs,
  and its input opacity type error. Default searchable to true to preserve the
  previously observed search behavior; explicit false disables typed search while
  preserving keyboard selection.

- Updated dependencies
  - @cohensive/select-core@0.16.1

## 0.16.0

### Minor Changes

- Add opt-in native token sorting in multiple mode, with configurable drag handles,
  custom handle renderers and slots, and shared theme and CSS hooks.

### Patch Changes

- Updated dependencies
  - @cohensive/select-core@0.16.0

## 0.15.1

### Patch Changes

- Refactor async options handling and fix token creation on paste when async is on.
- Updated dependencies
  - @cohensive/select-core@0.15.1

## 0.15.0

### Minor Changes

- Update slot names and slot props passing.

### Patch Changes

- Updated dependencies
  - @cohensive/select-core@0.15.0

## 0.14.6

### Patch Changes

- Update theme - dropdown indicator light theme fill.
- Updated dependencies
  - @cohensive/select-core@0.14.6

## 0.14.5

### Patch Changes

- Add default light color fill for indicators.
- Updated dependencies
  - @cohensive/select-core@0.14.5

## 0.14.4

### Patch Changes

- Tweak margins for single value element.
- Updated dependencies
  - @cohensive/select-core@0.14.4

## 0.14.3

### Patch Changes

- Update async options loading and abort controller behavior.
- Updated dependencies
  - @cohensive/select-core@0.14.3

## 0.14.2

### Patch Changes

- Update theme. Abort remote request on cache hit.
- Updated dependencies
  - @cohensive/select-core@0.14.2

## 0.14.0

### Minor Changes

- Update loading/options message. Update theme to include dark colors.

### Patch Changes

- Updated dependencies
  - @cohensive/select-core@0.14.0

## 0.13.0

### Minor Changes

- Fix open menu focus handling on keyboard events.

### Patch Changes

- Updated dependencies
  - @cohensive/select-core@0.13.0

## 0.12.0

### Minor Changes

- Refactor props watching on Vue 3. Async options handling. Auto Scroll behavior.

### Patch Changes

- Updated dependencies
  - @cohensive/select-core@0.12.0

## 0.11.1

### Patch Changes

- Add Readme
- Updated dependencies
  - @cohensive/select-core@0.11.1

## 0.11.0

### Minor Changes

- 926f377: Synced theme.ts and theme.css styles. Dev changes for deploy process. Minor fixes and cleanup.

### Patch Changes

- Updated dependencies [926f377]
  - @cohensive/select-core@0.11.0
