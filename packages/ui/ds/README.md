# The magazine's design system, copied

These files are the design system of Vedneměsíčník, copied unchanged from the design system's
artifact — `project/styles.css`, `project/components.css`, `project/tokens/*.css`,
`project/tokens/font-files/*.woff2` and `project/assets/og-share.jpg` of https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD.

**Copied from version `1796640446-0e36`** on 7 December 2026.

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
  `__names`, `__title` and `--wordmark` into `solo-card/`, `__text` into `solo-card-text/`,
  `__note` and `--quiet` into `solo-card-note/`, its rules for a link and a button into
  `public/link/` and `public/button-style.ts`; `.vdm-parentlink` into `parent-link/`;
  `.vdm-link` into `public/link/`; `.vdm-callout`, its tones, `--icon`, `__icon` and `__body`
  into `public/callout/`, `__title` into `public/callout-title/`, `__list` and its items' links
  into `public/callout-list/` and its rule for a `Link` into `public/link/`, `__group` into
  `public/callout-group/`, `__actions` into `public/callout-actions-style.ts`, which
  `public/callout-actions/` and `callout-actions-form/` draw with; `.vdm-empty`, `__title` and `__text` into `empty-state/` and its two
  parts; `.vdm-list-header` and `__action` into `list-header/` and its parts, `.vdm-page-title`
  into `list-header-title/`; `.vdm-statefilter*` into `state-filter/`; `.vdm-table` into
  `table/`, its `> *` rule as `[data-table] > &` into `table-row/` and `table-band/`; `.vdm-row`,
  its four modifiers, `.vdm-changed` on a row and the sticky head under `.vdm-table` into
  `table-row/`, `.vdm-row__title`, `__link` and `__sub` into `table-row-title/`;
  `.vdm-table__band`, `--selected`, `--last` and `> *` into `table-band/`; `.vdm-history` into
  `history/`, `__item`, `__time`, `__event`, `__who` and the 480 px container query into
  `history-item/`; `.vdm-toast` into
  `public/toast/`, `__text`, `__detail` and `__icon` into `public/toast-text/`,
  `public/toast-detail/` and `public/toast-error-icon/`, `__action` into
  `public/toast-action-style.ts`, `__close` into `public/toast-close/`, `.vdm-toast-stack` into
  `public/toast-stack.ts`, which `toast-stack/`, `toast-alerts/` and `toast-statuses/` draw
  with; `.vdm-dialog-backdrop` and `.vdm-dialog` into `dialog/`, `__title` into
  `dialog-title/`, `__body` into `public/dialog-body/`, `__text` into `public/dialog-text/`,
  `__actions` into `public/dialog-actions-style.ts`, which `public/dialog-actions/` and
  `dialog-actions-form/` draw with; `.vdm-actionmenu` and `.vdm-menu`, `__item` and `__sep` into
  `public/action-menu/`, the small `__trigger` into `public/button-style.ts`; `.vdm-copybutton`, `__value`,
  `__content`, `__cell`, `__off` and `__failed` into `public/copy-button/`, `__button` into
  `public/button-style.ts`; `.vdm-form__legend` and its `.vdm-field__required` into
  `public/required-legend/`; `.vdm-field` into `public/field/`, `__label` into
  `public/field-label-style.ts`, which `public/field-label/` and `public/field-group-legend/` draw
  with, `__required` and `__optional` into `public/field-marks/`, `__input`, its `--error` and
  `--locked` and `__textarea` into `public/field-control-style.ts`, which `public/field-input/` and
  `public/field-textarea/` draw with, `__hint` into `public/field-note-style.ts`, `__error` and
  `__erricon` into `public/field-error/`, which stands under the control with the hint after it,
  never in its place, and in a group after the legend and its hint; `.vdm-fieldgroup` into
  `public/field-group/`, `__legend` into
  `public/field-group-legend/`; `.vdm-radiogroup--tile` into `public/radio-tile-group/`, and
  `.vdm-radio`, `__input`, `--tile` and the locked choice into `public/radio-tile/`. Hand-written markup still draws from some of these blocks: the
  hand-written `h1.vdm-page-title` until #1249, `.vdm-changed` on Publikace's own wrappers of a
  link and a group, and Nastavení's `.vdm-actionmenu` and `.vdm-menu*` until #1248. A block
  no component draws is ported nowhere until one does: the plain `.vdm-radio` and `.vdm-radiogroup`
  without `--tile`, `.vdm-radio--yes`, `--maybe` and `--no`, `.vdm-field--grow`, `__hint--error`,
  `__clear`, `__search` and `__search-icon`, the input's `--sm`, `--bare`, `--search` and `--focus`, `.vdm-sidebar__site`, `__account--active`, the rows' `__row + __row` and
  `__row + __form`, `.vdm-signin--page` and `--card`, `.vdm-avatar img`, `.vdm-avatars`,
  `.vdm-wordmark--gradient`, `.vdm-row__more`, `.vdm-callout__close`, `.vdm-actionmenu__chip`,
  the default and `--lg` widths of `.vdm-actionmenu__trigger`, `.vdm-menu--start`, `--end` (the
  menu's inline `fixed` placement stands in for it), `__item--active`, `.vdm-copybutton__value--selected`, `__button--hover`,
  `__button--focus` and `.vdm-copybutton-icon*`. The rest of `.vdm-status*` still serves
  the hand-written tag of Publikace's `author-cards` until #1248.
