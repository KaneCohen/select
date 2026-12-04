# Select monorepo

Shared select/tokenfield core and companion Vue 2 and Vue 3 components, managed
with npm workspaces, Preconstruct, and Changesets.

## Packages

| Package | Directory | Purpose |
| --- | --- | --- |
| `@cohensive/select-core` | `packages/core` | Headless engine, defaults, types, and shared theme. |
| `@cohensive/select-vue-2` | `packages/ui-vue-2` | Vue 2 components. |
| `@cohensive/select-vue-3` | `packages/ui-vue-3` | Vue 3 components. |

The root `@cohensive/select` package is private. Publish the three workspace
packages through Changesets. The `defaults` and `types` directories are package
entrypoints, included in their parent package rather than published separately.

## Development

Run commands from this monorepo directory. See [current release checks](#current-release-checks)
for the existing lockfile and type-check issues before preparing a release.

```sh
npm ci
npm run dev
```

`dev` sets up Preconstruct's development entrypoints and generates the core theme.
For production bundles, run `npm run build`, then `npm run theme`. Package builds
clear generated distribution files, so theme generation must follow the build.

Local demo setup, rebuilding, and browser testing are documented in the sibling
[demo README](../demo/README.md).

## Publishing

This is a manual release workflow. The configuration in
[.changeset/config.json](.changeset/config.json) uses `master` as the base branch,
public npm access, and independent package versions (`fixed` and `linked` are
empty). A changeset can coordinate releases across several packages.

### 1. Describe the changes

For each publishable change, add a changeset and commit it with the source changes:

```sh
npm run changeset
npm run changeset -- status
```

Select the affected packages and the appropriate patch, minor, or major bump.
Changes to the core may also require changesets for the Vue packages. Changesets
updates internal dependency ranges and adds dependent releases as required by the
release plan. Review the status output before versioning.

### 2. Apply versions

Start from the intended release source on `master` with source changes committed.
Apply the pending release plan and synchronize the npm lockfile:

```sh
npm run version-packages
npm install --package-lock-only --ignore-scripts
```

`version-packages` updates package versions, internal dependency ranges, and
package changelogs, and consumes the applied changeset files. It does not publish
or commit anything (`commit` is `false`). Review the changed manifests,
changelogs, lockfile, and changeset deletions.

### 3. Validate the release contents

```sh
npm ci
npm test
npm run theme
npm exec -- tsc -b
npm pack --workspaces --dry-run
```

`npm test` builds all packages before running the core regression tests. Generate
the theme afterward so `packages/core/dist/select.css` is present. Resolve check
failures before publishing; the release script does not run these checks.

The pack dry run lists the files npm would publish without uploading packages.
Check that every released package contains its JavaScript bundles and TypeScript
declarations, and that the core also contains `dist/select.css`, `src/theme.ts`,
and the `defaults` and `types` entrypoint bundles. Consumers use `src/theme.ts`
for Tailwind content scanning. The manifests currently have no `files` allowlist,
so the preview also includes source, configuration, and core test files.

Commit the reviewed version changes before publishing, because the release tags
will point to the current commit:

```sh
git add packages .changeset package-lock.json
git commit -m "Version packages"
```

Generated `dist` files are ignored by Git and are rebuilt during release.

### 4. Publish and push tags

Use an npm account with publish access to the `@cohensive` packages. Confirm the
account, running `npm login --registry=https://registry.npmjs.org` first if needed:

```sh
npm whoami --registry=https://registry.npmjs.org
```

Publish the versioned packages:

```sh
npm run release
```

This runs `npm run build`, then `npm run theme`, then `changeset publish`.
Changesets publishes workspace package versions that are missing from the
registry, using public access and the `latest` dist-tag for a normal release.
It does not apply pending changesets or bump versions.

Successful publishes create annotated local tags such as
`@cohensive/select-core@<version>`. Changesets does not push the Git commit or tags:

```sh
git push origin master --follow-tags
```

Confirm the published versions:

```sh
npm view @cohensive/select-core version
npm view @cohensive/select-vue-2 version
npm view @cohensive/select-vue-3 version
```

If publishing partially fails, resolve the reported error and rerun
`npm run release` from the same version commit. Changesets checks the registry
and skips versions that are already published.

## Current release checks

The publishing review found two issues to resolve before the next release:

- `npm ci --dry-run --ignore-scripts` fails because `package-lock.json` is out of
  sync with the root and workspace manifests. Synchronize it with
  `npm install --package-lock-only --ignore-scripts`, review and commit the diff,
  then confirm a clean `npm ci` succeeds. Synchronize it again after versioning.
- `npm exec -- tsc -b` reports an existing Vue 2 error in
  `packages/ui-vue-2/src/Typehead.ts`: the inline style uses `opacity: number | null`.
  The bundle build succeeds, so a successful `npm run release` build does not
  establish that type checking passes.
