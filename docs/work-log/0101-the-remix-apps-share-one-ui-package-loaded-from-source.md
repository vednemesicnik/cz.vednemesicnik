# 0101. The Remix apps share one UI package, loaded from source

- Date: 2026-11-30
- Issues: #1168
- Later: 0115, 0118, 0178

## Context

Publikace held the only copy of the design system (`app/ui/public/ds/`, byte for byte from the
design system's artifact) and the Remix components that write its `vdm-*` markup. Účty
(`apps/ucty`) and Schůzky (`apps/schuzky`) are designed to draw the same system with the same
kind of components. A copy per app would make each design-system refresh three copies to keep
byte for byte, and a component fixed in one app (#1147, #1114, #1156) would stay broken in the
others. The workspace had one package per application (log 0086, 0087).

## Outcome

**`packages/ui` (`@vednemesicnik/ui`, private) holds the design system's copy in `ds/` and the
generic components**, and `pnpm-workspace.yaml` lists `packages/*` beside `apps/*`. A module
belongs there when it writes a design-system component's markup and imports nothing from an
app's domain, routes, middleware or auth; the islands, and `typography.ts` they import, sit under
its `public/`.

**It ships sources, not a build.** An app imports a file (`@vednemesicnik/ui/public/callout/component.tsx`),
and `remix/node-tsx` transforms it through its real path, `packages/ui/…`, so Node's refusal to
strip types under `node_modules` does not apply. The package has its own `tsconfig.json`, whose
`jsxImportSource: "remix/component"` keeps its JSX from compiling for React.

**Each app's asset server mounts it** (`ui: '../../packages/ui'`) and allows exactly its `ds/**`
and `public/**`, denying its tests. The stylesheet, fonts and islands get the app's own
fingerprinted `/assets/ui/…` URLs, compiled for that app's browser floor (log 0099).

**One `remix` instance.** The package takes `remix` as a peer dependency at the apps' version,
and as a dependency at the same version, because the image's `pnpm install --prod` links no peer
of a workspace package and the package's own imports of `remix` would find nothing. A root test
holds the version; a Publikace test holds that the package and the app resolve `remix` to the
same directory, because the components read the app's request context (`CsrfField`) and hydrate
on its component runtime.

**It is never deployed or tagged on its own.** `scripts/release-version.ts` counts a change under
`packages/<name>/` as a change of every app whose manifest depends on it as `workspace:*`, so
the app's own tag (log 0089) carries it. CI checks it as `ui-*` (`.github/workflows/ui.yml`),
and Publikace's jobs run on a change there too.

## What follows

- Účty starts on the package: it declares `@vednemesicnik/ui` and `remix` at the same version,
  mounts the package and allows the same two folders.
- The page shell (`Layout`, `Panel`) and Publikace's page-change machinery stay in Publikace
  until Účty's first screens show what of them is shared. The browser floor stays per app.
- A design-system refresh is one PR into `packages/ui/ds/`, for every Remix app at once.
- Revisit the source-not-a-build choice if an app ever runs on a runtime that cannot transform
  `.tsx`, or if the package is used outside this workspace.

[packages/ui/AGENTS.md](../../packages/ui/AGENTS.md) describes the package as it is.

## Turned down

- **A copy of `ds/` and the components in every app** — three copies to keep byte for byte.
- **A built package (compiled JavaScript in `dist/`)** — a build step nothing else in the Remix
  apps has, and a second place for a component's source to drift from what runs.
- **`allowPackages: ['@vednemesicnik/ui']` instead of a mount and `allowFiles`** — it refuses
  the files as outside every mount, and once mounted it would hand the browser the whole package:
  the README, the manifest, the tests and the server-only components.
