# The magazine's design system, copied

These files are the design system of Vedneměsíčník, copied unchanged from the design system's
artifact — `project/styles.css`, `project/components.css`, `project/tokens/*.css`,
`project/tokens/font-files/*.woff2` and `project/assets/og-share.jpg` of https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD.

**Copied from version `1796561522-dac9`** on 6 December 2026.

- **One copy for every Remix app.** Publikace, Účty and Schůzky draw from it. A refresh is one
  PR that changes every app at once, as a token changed in the design system is meant to.
- **Do not edit them here.** A change goes into the design system first, and then the files are
  copied again, all of them, and the version above is updated.
  `apps/publikace/docs/design-project.md` says why: the system is shared by the magazine,
  Fakturace and the Remix apps.
- **`styles.css` is the one entry.** Each app's asset server mounts the package and links it
  (`apps/publikace/app/assets.ts`), and rewrites its `@import` and `url()` references to the
  app's `/assets/ui/ds/…`, the two fonts included.
- **oxfmt leaves this folder alone** (`packages/ui/.oxfmtrc.json`), so a refresh stays a
  byte-for-byte copy and its diff shows only what the design system changed.
- **The copy is the reference, and the components own their styles.** The design system's
  components are React, which the Remix apps do not run. A component of this package carries its
  block of `components.css` in a `css()` of its own and writes no `vdm-*` class (epic #1274;
  Component API, § A package component styles itself). One not ported yet still writes the
  classes and draws from the linked `styles.css`, until #1279 stops serving `components.css`.
- **A refresh is ported, not only copied.** Its diff of `components.css` is the list of blocks
  that changed, and each is ported by hand into the component that owns it, in the same PR:
  `.vdm-btn*` and `.vdm-spinner` into `public/button-style.ts` and `public/button/`; `.vdm-status`,
  its six tones, `--on-tint`, `--inline` and the container rules that name it into
  `status-tag/`; `.vdm-sidebar*` into `panel/` and the `panel-*/` part that draws each element;
  `.vdm-topbar` and `__title` into `app-shell/`, `__menu` into `public/button-style.ts`;
  `.vdm-avatar` into `avatar/`; `.vdm-wordmark*` into `wordmark/`; `.vdm-signin`, `__head`,
  `__names`, `__title` and `--wordmark` into `sign-in-card/`, its rules for a link and a button
  into `public/link/` and `public/button-style.ts`; `.vdm-parentlink` into `parent-link/`;
  `.vdm-link` into `public/link/`. A block no component draws is ported nowhere until one does:
  `.vdm-sidebar__site`, `__account--active`, the rows' `__row + __row` and `__row + __form`,
  `.vdm-signin--page` and `--card`, `.vdm-avatar img`, `.vdm-avatars` and
  `.vdm-wordmark--gradient`. `.vdm-signin__text` and `__note` still style the sentences the apps
  write in the card, until #1246. The rest of `.vdm-status*` still serves the hand-written tag
  of Publikace's `author-cards` until #1248.
