# The magazine's design system, copied

These files are the design system of Vedneměsíčník, copied unchanged from the design system's
artifact — `project/styles.css`, `project/components.css`, `project/tokens/*.css`,
`project/tokens/font-files/*.woff2` and `project/assets/og-share.jpg` of https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD.

**Copied from version `1796561522-dac9`** on 6 December 2026.

- **One copy for every Remix app.** Publikace draws from it today, and Účty and Schůzky are
  designed to. A refresh is one PR that changes every app at once, as a token changed in the
  design system is meant to.
- **Do not edit them here.** A change goes into the design system first, and then the files are
  copied again, all of them, and the version above is updated.
  `apps/publikace/docs/design-project.md` says why: the system is shared by the magazine,
  Fakturace and the Remix apps.
- **`styles.css` is the one entry.** Each app's asset server mounts the package and links it
  (`apps/publikace/app/assets.ts`), and rewrites its `@import` and `url()` references to the
  app's `/assets/ui/ds/…`, the two fonts included.
- **oxfmt leaves this folder alone** (`packages/ui/.oxfmtrc.json`), so a refresh stays a
  byte-for-byte copy and its diff shows only what the design system changed.
- **Components write the markup, this styles it.** The design system's components are React,
  which the Remix apps do not run; a component in this package or in an app's `app/ui/` writes
  the same `vdm-*` classes, as Publikace's `app/ui/panel/` does for `AdminSidebar`.
- **But a ported component styles itself.** The `.vdm-btn*` and `.vdm-spinner` blocks of
  `components.css` live on in `public/button-style.ts` and `public/button/component.tsx`, so a
  refresh that changes them is ported there by hand, in the same PR (epic #1274).
