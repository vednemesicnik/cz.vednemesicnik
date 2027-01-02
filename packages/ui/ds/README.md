# The magazine's design system, copied

These files are the design system of Vedneměsíčník, copied unchanged from the design system's
artifact — `project/tokens.json`, `project/components/bundle.css`, `project/fonts/*.woff2` and
`project/assets/og-share.jpg` of https://claude.ai/artifact/PqJtpBPrbbf3f9zEw3gMVD.

**Copied from version `1798894895-80d0`** on 2 January 2027.

- **One copy for every Remix app.** Publikace, Žádosti, Schůzky, Portál and Úkoly draw from it. A refresh is one
  PR that changes every app at once, as a token changed in the design system is meant to.
- **Do not edit them here.** A change goes into the design system first, and then the files are
  copied again, all of them, and the version above is updated.
  `apps/publikace/docs/design-project.md` says why: the system is shared by the magazine,
  Fakturace and the Remix apps.
- **`tokens.json` is the source of every value.** The design system's own `tokens.css` is
  generated from it with a `[data-theme]` block per theme, which only a switch would set, so it
  is not copied. `tokens/generate.ts` writes `public/tokens.css` from `tokens.json` and the
  composites at the head of `components/bundle.css` instead, a value that differs by theme as
  one `light-dark()`, so the pages follow the system's mode with no script (log 0100). After a
  refresh run `pnpm ui:tokens`; `tokens/generate.test.ts` fails while the file is behind.
- **Only the tokens and the fonts are served.** Each app's asset server mounts the package and
  links `public/styles.css` (`packages/server-kit/assets.server.ts`), which imports
  `public/tokens.css` and carries the three rules of `components/bundle.css` that no component
  owns; the server rewrites its `@import` and `url()` references to the app's `/assets/ui/…`, the
  two fonts in `fonts/` included. `tokens.json` and `components/bundle.css` are never linked, nor
  served.
- **oxfmt leaves this folder alone** (`packages/ui/.oxfmtrc.json`), so a refresh stays a
  byte-for-byte copy and its diff shows only what the design system changed.
- **The copy is the reference, and the components own their styles.** The design system's
  components are React, which the Remix apps do not run. `components/bundle.css` holds their
  classes after the composites; a component of this package carries its block in a `css()` of
  its own and writes no `vdm-*` class (epic #1274; Component API, § A package component styles
  itself).
- **A refresh is ported, not only copied.** Its diff of `components/bundle.css` is the list of blocks
  that changed, and each is ported by hand into the component that owns it, in the same PR:
  `.vdm-sr-only`, the rule for a focused wrapper around a `.vdm-callout` and the forced-colours
  `:focus-visible` rule into `public/styles.css`;
  `.vdm-btn*` and `.vdm-spinner` into `public/button-style.ts` and `public/button/`; `.vdm-status`,
  its six tones, `--on-tint`, `--inline` and the container rules that name it into
  `public/status-tag/`; `.vdm-sidebar*` into `public/panel/` and the `panel-*/` part that draws each element, `__manual`
  into `public/panel-manual/` and its rule on `__version` into `public/panel-version/`;
  `.vdm-topbar` and `__title` into `public/app-shell/`, `__menu` into `public/button-style.ts`;
  `.vdm-avatar` into `public/avatar/`; `.vdm-wordmark*` into `public/wordmark/`; `.vdm-brandhead*` into `public/brand-head/`; `.vdm-signin`, `__head`,
  `__names`, `__app`, `__title` and `--wordmark` into `public/solo-card/`, `__text` into `public/solo-card-text/`,
  `__note` and `--quiet` into `public/solo-card-note/`, its rules for a link and a button into
  `public/link/` and `public/button-style.ts`; `.vdm-parentlink` into `public/parent-link/`;
  `.vdm-link` into `public/link/`; `.vdm-disclosure*` into `public/disclosure/`, which every
  `__details`, `__returned`, `__more` of a history, `__quoted` and `__sent` below is drawn with; `.vdm-callout`, its tones, `--icon`, `__icon` and `__body`
  into `public/callout/`, `__title` into `public/callout-title/`, `__list` and its items' links
  into `public/callout-list/` and its rule for a `Link` into `public/link/`, `__group` into
  `public/callout-group/`, whose links are drawn by `public/link/`, `__returned` into `public/callout-returned/`, `__details`, the look of its `<pre>`, into `job-detail/`,
  `__actions` into `public/callout-actions-style.ts`, which
  `public/callout-actions/` and `callout-actions-form/` draw with; `.vdm-empty`, `__title` and `__text` into `public/empty-state/` and its two
  parts; `.vdm-list-header` and `__action` into `public/list-header/` and its parts, `--wrap` into `ListHeader`'s `isWrapping`
  and `public/list-header-action/`; `.vdm-page-title`,
  with its rules under `.vdm-list-header` and `.vdm-detail-header`, into `public/page-title/`;
  `.vdm-page-lead` into `public/page-lead/`; `.vdm-detail-header` into `public/detail-header/`,
  `__about` into `public/detail-header-about/`, `__facts` and `--error` into
  `public/detail-header-facts/`, `__actions` into `public/detail-header-actions/`, `__note` into
  `public/detail-header-note/`, its rules on `.vdm-status` into `public/status-tag/` and its rule on
  the menu of a group into `public/action-menu/`; `.vdm-detail-section` into
  `public/detail-section/`, `__head` into `public/detail-section-head/`, `__title` into
  `public/detail-section-title/`, `__actions` into `public/detail-section-actions/`;
  `.vdm-settings` into `public/settings/`, its rule on a section into `public/detail-section/` and
  `__listhead`, its margin as a padding, into `public/settings-list-head/`;
  `.vdm-heading-count` into `public/heading-count/`; the waiting ink shared by
  `.vdm-waiting-count` and `.vdm-statefilter__count--attention` into `public/waiting-ink.ts`,
  which `public/waiting-count/`, `public/state-filter-style.ts` and the panel's count in
  `public/panel-item/` draw with; `.vdm-statefilter*` into
  `public/state-filter/`, its `__item` and `__count` into `public/state-filter-style.ts`, its `__pick`, `__value`, `__panel`
  and `__submit` into `public/state-filter-pick/`, `__options` and `__option`, a checkbox or a link, into `public/filter-option-style.ts`, which
  `public/state-filter-pick/` and `public/filter-menu/` draw with; `.vdm-filterbar` into `public/filter-bar/`, `__search` into `public/filter-bar-search/`;
  `.vdm-filtermenu` with its `__trigger`, `__face`, `__name`, `__value`, `__panel` and `--set` into `public/filter-menu/`, and its rule on `__options` into
  `public/filter-option-style.ts`; `.vdm-check__input` into `public/check-input-style.ts`; `.vdm-table` into
  `public/table/`, `--framed` into the same file and its rules for a row into `public/table-row/`, its `> *` rule as `[data-table] > &` into `public/table-row/` and `public/table-band/`; `.vdm-row`,
  its four modifiers, the inset of `.vdm-changed` on a row and the sticky head under `.vdm-table` into
  `public/table-row/`, `.vdm-row__title`, `__link` and `__sub` into `public/table-row-title/`;
  `.vdm-table__band`, `--selected`, `--last` and `> *` into `public/table-band/`; `.vdm-history` into
  `public/history/`, `__item`, `__time`, `__event`, `__who`, `__detail`, `__text` and the 480 px container query into
  `public/history-item/`; `.vdm-board` and `__cols` into `public/board/`, `__col` with its container query into
  `public/board-column/`, with `--target`, `--refusing` and `__wait` into the same file, `__head`, `__title`, `__tool`, `__list` and `__empty` into `public/board-column-head/`,
  `public/board-column-title/`, `public/board-column-tool/`, `public/board-list/` and `public/board-empty/`, `__foot` into `public/board-column-foot/`, `__drop` into
  `public/board-list/` and, where the card lands first, `public/board-column-head/`, `__refuse` into `public/board-refusal/`, `--dragging` into
  `public/board/`, `__count` drawn by
  `public/heading-count/`; `.vdm-taskcard` with `--movable`, `--lifted`, `--away` and what `--saving` does to it into `public/task-card/`, `__title`, `__meta`, `__num`,
  `__due--late`, `__people` and `__actions` into `public/task-card-title/`, `public/task-card-meta/`,
  `public/task-card-number/`, `public/task-card-due/`, `public/task-card-people/` and
  `public/task-card-actions/`, the tap area of its buttons into `public/button-style.ts`, `__free` drawn by
  `public/waiting-count/`; `.vdm-recordlist` into `public/record-list/`, its rule on a row's `<li>` and `.vdm-recordrow` into
  `public/record-row-style.ts`, which `public/record-row/` and, for `--unlinked`, `public/unlinked-record-row/` draw
  with, `__title` with its hover and its ink under `--unlinked`, `__meta`, `__late`, `__note` and `__tag`, made a flex box, into
  `public/record-row-title/`, `public/record-row-meta/`, `public/record-row-late/`, `public/record-row-note/`
  and `public/record-row-tag/`; `.vdm-phonelist` into `public/phone-list/`, `.vdm-phonerow` into `public/phone-row/`,
  `__head`, `__title`, `__value`, `__foot`, `__about`, `__fact`, `__late` and `__actions` into the `public/phone-row-*/` part of the
  same name, `--muted` into the head's and the value's, the rule on `.vdm-status` into `public/status-tag/` and those on
  `.vdm-btn` into `public/button-style.ts`; `.vdm-avatars` and `__more` into `public/avatar-stack/`, its rules on a face into
  `public/avatar/`; `.vdm-toast` into
  `public/toast/`, `__text`, `__detail` and `__icon` into `public/toast-text/`,
  `public/toast-detail/` and `public/toast-error-icon/`, `__action` into
  `public/toast-action-style.ts`, `__close` into `public/toast-close/`, `.vdm-toast-stack` into
  `public/toast-stack.ts`, which `public/toast-stack/`, `public/toast-alerts/` and `public/toast-statuses/` draw
  with; `.vdm-dialog-backdrop` and `.vdm-dialog` into `public/dialog/`, `__title` into
  `public/dialog-title/`, `__body` into `public/dialog-body/`, all three through `public/dialog-look.ts`, which
  `public/copy-by-hand-dialog/` draws with too, `__copy` into `public/copy-by-hand-dialog/`, `__aside` into
  `public/dialog-actions-aside/`, `__pair` into `public/dialog-actions-pair/`, `__text` into `public/dialog-text/`,
  `__actions` into `public/dialog-actions-style.ts`, which `public/dialog-actions/` and
  `dialog-actions-form/` draw with; `.vdm-actionmenu`, `.vdm-menu`, `--end`, `--start`, `__item`, `__item--danger` and `__sep` into
  `public/action-menu/`, `__copy`, `__copied` and `__off` into `public/action-menu-copy-face/`, `.vdm-actionmenu__group` into `public/action-menu-group/` and its rules on the menu into
  `public/action-menu/`, the small `__trigger` into `public/button-style.ts`; `.vdm-selectionbar` into `public/selection-bar/`, its rule on an outline button
  into `public/button-style.ts`, `__count`, `__sum`, `__sep` and `__end` into `public/selection-bar-count/`,
  `selection-bar-sum/`, `selection-bar-separator/` and `selection-bar-clear/`; `.vdm-metrics` into
  `public/metrics/`, `.vdm-metric` into `public/metric/`, `__label`, `__value` and `__meta` into
  `public/metric-label/`, `metric-value/` and `metric-meta/`; `.vdm-copybutton`, `__value`
  and `__failed` into `public/copy-button/`, `__content`, `__cell` and `__off` into `public/copy-button-face/`; `.vdm-sendlink` and its
  `__row` into `public/copy-link-header/`, `__row` around a `CopyButton` into `public/send-link-row/` and its
  rules on that button into `public/copy-button/`, all but the value's `line-height`, which would make the
  block taller on a computer; `.vdm-paper`, `__sheet` and `--fixed` into `public/paper-photo/`; `.vdm-copybutton__button` into
  `public/button-style.ts`; `.vdm-form__legend` and its `.vdm-field__required` into
  `public/required-legend/`; `.vdm-field__search`, `__search-icon`, `__input--search` and `__clear`
  into `public/search-field/`; `.vdm-field` into `public/field/`, `__label` into
  `public/field-label-style.ts`, which `public/field-label/` and `public/field-group-legend/` draw
  with, `__required` into `public/field-marks/` and `__optional` into `public/field-optional/`,
  `__input`, its `--error` and `--locked` and `__textarea` into `public/field-control-style.ts`, which `public/field-input/` and
  `public/field-textarea/` draw with, `__select` with its rules on the control into the same file, which
  `public/field-select/` draws with, and `__select-icon` into `public/field-select/`, `__hint` into `public/field-note-style.ts`, its `--counted` and `__count` into `public/character-count/`, `__error` and
  `__erricon` into `public/field-error/`, which stands under the control with the hint after it,
  never in its place, and in a group after the legend and its hint; `.vdm-fieldgroup` into
  `public/field-group/`, `__legend` into
  `public/field-group-legend/`; `.vdm-repeat` and `__add` into `public/repeated-fields/`, `__head` into
  `public/repeated-field-head/` and its rule on a focused name into
  `public/repeated-fields-card-title/`, `__item--card`, an item of several fields, into
  `public/repeated-fields-card/`; `.vdm-repeat--rows` into `public/repeated-rows/`, `__rows` into
  `public/repeated-rows-grid/`, `__columns` into `public/repeated-rows-columns/`, `__row` into
  `public/repeated-row/` and its rule for an input into `public/field-control-style.ts`, `__fact` into
  `public/repeated-row-fact/`, `__more` into `public/repeated-row-more/`, `__wide` into `public/repeated-row-wide/`, `__name` into
  `public/repeated-row-name/`, `--named` into the part each of its rules names, and `__remove`, which
  `public/repeated-row-remove/` draws, into `public/button-style.ts`; `.vdm-radiogroup` into `public/radio-group/`, `.vdm-radio` as it stands
  alone into `public/radio/`, with the dial `__input` in `public/radio-dial-look.ts`; `.vdm-radiogroup--tile` into `public/radio-tile-group/`, and
  `.vdm-radio`, `__input`, `--tile`, the locked choice and the tones `--yes`, `--maybe` and
  `--no` into `public/radio-tile/`; `.vdm-radiogroup--row` into `public/radio-row-group/`, `.vdm-radio`, `__input`,
  `--row`, `__body` and the locked choice into `public/radio-row/`, `__tag` into
  `public/radio-row-tag/` and `__detail` into `public/radio-row-detail/`; `.vdm-votecell`, `__icon` and its six tones into
  `public/vote-cell/`; `.vdm-tally` into `public/tally/`, `__count`, its three tones and `__open` into
  `public/tally-count-style.ts`, which `public/tally-count/` and `public/tally-open/` draw with, `__note` into `public/tally-note/`, `__who` into
  `public/tally-who/`, and its rule on `.vdm-waitline` is `WaitLine`'s `edge`; `.vdm-badge` and its five
  colour tones into `public/badge/`; `.vdm-queue` into `public/queue/`, `.vdm-queue-item` and
  `--settled` into `public/queue-item/`, `__head`, `__about`, `__kind` with its settled colour, `__title`, `__meta`
  and the 438 px container query on `__about` into `public/queue-item-head/`, its rules on `.vdm-status`
  into `public/status-tag/`, `__quote` with its settled fill, `--clamp` and `--parts` into `public/queue-item-quote/`, `__own` into
  `public/queue-item-own/`, `__quoted` and `__quoted-text` into `public/queue-item-quoted/`, `__more`
  into `public/queue-item-more/`, `__actions` into `public/queue-item-actions/`, `__sent`
  into `public/queue-item-sent/`, `__reply`, `__reply-meta` and `__reply-text` into
  `public/queue-item-reply/`, `__compose` into `public/queue-item-compose/` and its textarea rule
  into `public/field-control-style.ts`; `.vdm-upload`, `__row`, `__text`, `__track`, `__bar`, the
  `vdm-upload-slide` keyframes, copied as `vdm-upload-status-slide`, and the track's and the bar's
  rules in forced colours into `public/upload-status/`,
  `__cancel` into `public/upload-status-cancel/`; `.vdm-dropzone`, its rules on the file input,
  `--over`, `--error` and the locked zone into `public/drop-zone/`, `__drop` into
  `public/drop-zone-drop/`, `__thumb` into `public/drop-zone-thumb/`, which shrinks in a narrow zone
  where the block does not; `.vdm-file`, `__thumb`, `__text`, `__name`, `__meta` and its rule for a
  button into `public/file-row/`; `.vdm-imagetile__failtext` into
  `public/image-tile-fail-text/`; `.vdm-detail-rows` into `public/detail-rows/`, its row's `align-items` into
  `public/detail-row/`, its value's `overflow-wrap` into `public/detail-row-value/`; `.vdm-detail-row__text` into
  `public/detail-row-text/`; `.vdm-dialog__subject` into `public/dialog-subject/`; `.vdm-detail`, as the container of its layout with `__grid` into `public/detail-layout/`, `__col`
  into `public/detail-column-style.ts`, which `public/detail-main/` and `public/detail-aside/` draw with, `.vdm-detail-row` and its 480 px container rules into `public/detail-row/`,
  `__label` into `public/detail-row-label/`, `__value` into `public/detail-row-value/`, `__actions`
  into `public/detail-row-actions/`; `.vdm-detail-list` with its 480 px container rules and `--short` into
  `public/detail-list/`; `.vdm-seg` into `public/segmented-choice/`, `__opt` and its
  input into `public/segmented-choice-option/`; `.vdm-waitline`, `--window`, their forced-colors
  rule and the `vdm-upload-slide` keyframes, copied as `vdm-wait-line-slide`, into
  `public/wait-line/`; `.vdm-foot`, without its outer margin, into `public/block-foot/`;
  `.vdm-tabs` into `public/tabs/` and `__tab` into `public/tab/`; `.vdm-num` into `public/tabular-figure/`; `.vdm-chip` and `--muted` into
  `public/chip/`, `__note` into `public/chip-note/`, `__remove` into `public/chip-remove/`; `.vdm-changed` with its `::before` and `> *` into
  `public/change-slab.ts`, which `public/change-tint/`, `public/table-row/`, `public/order-row/` and `public/task-card/` draw with,
  `--overhang` into `public/change-tint/` and its rules on an outline button into `public/button-style.ts`; `.vdm-access` into `public/access-list/`, `__heading` into
  `public/access-heading/`, `__lead` into `public/access-lead/`, `__row` into
  `public/access-row/`, `__who` into `public/access-who/`, `__icon` into
  `public/access-group-icon/`, `__text` into `public/access-text/`, `__name` into
  `public/access-name/`, `__you` into `public/access-you/`, `__meta` into `public/access-meta/`,
  `__end` into `public/access-end/`, `__note` into `public/access-note/`, its rule on the row
  into `public/access-row/` and its rule on `__who` into `public/access-who/`, `--actions` into
  `public/access-list/` and its 480 px container rules into `public/access-row/`, `public/access-who/`
  and `public/access-end/`, and the add form under the list into `access-add-form/`;
  `.vdm-email-address` and its `__domain` into `public/email-address/`; `.vdm-accounts` into
  `public/account-list/`, `.vdm-account` into `public/account-card/`, `__head` into
  `public/account-card-head/`, `__name` and `__domain` into `public/account-card-name/`, `__text` and
  `__hint` into `public/account-card-text-style.ts`, which `public/account-card-text/` and
  `public/account-card-hint/` draw with, `__act` into `public/account-card-action/`; `.vdm-order` into `public/order-list/`, `__row` and its
  first and last corners into `public/order-row/`, `__text` into
  `public/order-row-text/`, `__title`, a link or not, into `public/order-row-title/`, `__detail` into
  `public/order-row-detail/`, `__fact` and its 480 px container rule into
  `public/order-row-fact/`, `__end` into `public/order-row-end/`, and of its ordering mode `__row--moves` and
  `__row--lifted` with its `::before` into `public/order-row/`, `__lead`, `__grip` and `__position` into
  `public/order-row-lead/`, `__moves` into `public/order-row-moves/` and its rules on the buttons into
  `public/button-style.ts`, `__slot` and `--dragging` into `public/order-list/`. A block
  no component draws is ported nowhere until one does: `.vdm-sendlink__head`, `__title`, `__meta`, `__text` and `__acts`, the plain `.vdm-radio` and `.vdm-radiogroup`
  without `--tile` or `--row`, `.vdm-field--grow`, `__hint--error`,
  the input's `--sm`, `--bare` and `--focus`, `.vdm-sidebar__site`, `__account--active`, the rows' `__row + __row` and
  `__row + __form`, `.vdm-signin--page` and `--card`, `.vdm-avatar img`,
  `.vdm-wordmark--gradient`, `.vdm-row__more`, `.vdm-callout__close`, `.vdm-actionmenu__chip`,
  the `--lg` width of `.vdm-actionmenu__trigger`, `.vdm-menu__item--active`, `.vdm-badge--outline`, `--preview`, `.vdm-copybutton__value--selected`, `__button--hover`,
  `__button--focus`, `.vdm-copybutton-icon*`, `.vdm-upload--compact`, `.vdm-dropzone__actions`, `.vdm-file--record`, every `.vdm-imagetile` rule but `__failtext`, `.vdm-detail__grid--single`, `__block`
  and the rules on an empty `__aside`, `.vdm-detail-row--start`, `--list`, `__list-actions`,
  `.vdm-seg__result`, `.vdm-statefilter > .vdm-tooltip-anchor`, `.vdm-filterbar__menus` and `__clear`, `.vdm-filtermenu__more`, `__none`, `__search`, `__panel--several` and the button without an answer, `.vdm-board__list:has(+ .vdm-board__empty)`,
  `.vdm-taskcard__people > span:last-child`, `.vdm-num--amount`, `.vdm-chipinput--focus`,
  `.vdm-checks`, `.vdm-listbox__option--rich`, `__label`, `__note`, `__create-note` and `.vdm-nextsteps*`.
- **These looks are the package's own**, with no block here to compare them with after a refresh:
  the focus ring and the forced colours of `Tab` (`public/tab/`), which `.vdm-tabs__tab` lacks.
