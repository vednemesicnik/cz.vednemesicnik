# AGENTS.md — @vednemesicnik/ui

The design system's copy and the generic components the Remix apps of the repository draw with.
A private workspace package, never deployed or tagged on its own: each app loads it from its
sources and serves what the browser may fetch through a mount of its own asset server. The
repository's guide is the root [AGENTS.md](../../AGENTS.md); Publikace, the first app on it, is
[apps/publikace/AGENTS.md](../../apps/publikace/AGENTS.md).

## What lives here

- **`ds/`** — the design system's copy, byte for byte, pinned to a version: the reference the
  components are ported from. Its [README.md](ds/README.md) says which version, and that a
  refresh diffs the copy and ports each changed block into the component that owns it. oxfmt
  and oxlint leave it alone.
- **`public/`** is the whole of what the asset server hands a browser, and so every component
  and module that a browser can load: anything that imports nothing server-only lives here, an
  island or not (log 0118). The page frames are here, `public/card-page/` (`CardPage`, one card in
  the middle of the window) and `public/brand-head/` (`BrandHead`, the mark and the two names
  above a hairline) with `public/brand-head-end/` (`BrandHeadEnd`, whose page it is, at the row's
  end), and the page shell of the administrators' screens: `public/app-shell/` (the panel beside
  the page, the phone's top bar and menu), the panel's parts (`public/panel/`,
  `public/panel-brand/`, `public/panel-nav/`, `public/panel-item/`, `public/panel-separator/`,
  `public/panel-foot/`, `public/panel-user/`, `public/panel-manual/` with the manual's address in
  `public/manual-path.ts`, `public/panel-version/`),
  `public/page-column.ts`, the page's padding and width, and the toast's place at the page's end:
  `public/toast-slot/` (`ToastSlot`, with the app's tallest toast) and `public/toast-room.ts`
  (`TOAST_ROOM`, spread into the page column's `css()`, and `toastScrollPadding`), both keyed on
  a toast in the slot rather than on a prop, so a toast the browser draws there takes the same
  room; each app's `Layout` and `Panel` fill them. `pairScrollPadding` there is the room of that
  toast above the server's. The islands (`public/copy-button/component.tsx`,
  `public/share-button/`, `public/copy-link-header/`, over the copying in `public/copying.ts`) stand beside them, with `public/typography.ts` (`` tied`…` ``,
  `keepOneLetterWords` and `atClock`, a time with its _ve_ or _v_), `public/email-shape.ts`
  (`isEmailShaped`, `EMAIL_MAX_LENGTH`), the check of an address's shape for the server and the
  browser alike, and `public/own-wait.ts`, the threshold, the mark and the end of a write's own wait,
  which every app's islands share. `public/search-form.ts` holds the mark a list's `GET` search form
  carries to be sent while it is typed into, and the pause before it.
  A page change that waits or fails (log 0178) is `public/page-change.ts`, its words and rules, and
  three islands: `public/page-change-wait/` (`PageChangeWait`, first in every app's `Document`), the
  window line and its sentence for a screen reader, which goes into the phone's menu while that is
  open, through a region `AppShell` draws there; `public/page-change-failure/` (`PageChangeFailure`),
  the toast that `PageToasts` draws unless a dialog stands over the page; and
  `public/page-change-failure-callout/` (`PageChangeFailureCallout`), which `DialogBody` starts with.
  An island adds a listener to `handle.frame` only where `typeof window !== 'undefined'`: on the
  server every island of a page shares one frame, and Node warns of a leak from the eleventh on
  (`public/frame-listeners.test.tsx`).
  A dialog's form sent within the page names where its result shows with `returnMark()`
  (`public/page-change-failures.ts`), which `PendingSubmit`'s `cancel` does by itself.
  **A closed dialog gives the focus back** (log 0190): `public/dialog-return/` (`DialogReturn`),
  the island `AppShell` draws, remembers the link or the `GET` form that opened a dialog and,
  after _Zrušit_, Esc or the browser's Back, focuses it, its „⋯“ or the page's `<h1>`, so a page a
  dialog stands over needs that heading in its `<main>` and nothing else. Its rules are
  `public/dialog-opener.ts`. A page that marks a place with `autofocus` keeps it.
  `public/marked-block.ts` is what `DialogReturn` and `MarkedInView` share: bringing the whole row
  of a focused control into sight.
  `public/form-stamp-fields/` (`FormStampFields`, `HONEYPOT_FIELD`, `STAMP_FIELD`) draws a public
  form's honeypot, which the server kit's `form-stamp.server.ts` checks.
  `public/resolve-page.ts` is the browser runtime's `resolveFrame` every app hands `run()`: it
  shows the app's error page after a page change, except over a page that says a failed send
  itself or after a reload in the background (log 0177), and `public/error-words.ts` holds the
  page's sentences.
  `public/styles.css` is the one stylesheet every page links: `public/tokens.css`, the tokens and
  fonts of `ds/`, `vdm-sr-only`, the wrapper of a focused message left without an outline and the
  keyboard ring in forced colours, the three rules no component owns. A custom property a component animates is registered by an `@property` key in
  that component's own `css()`, its descriptors written as strings (`inherits: 'false'`), since
  `css()` leaves a boolean out. An app's asset server allows `public/**`, `ds/fonts/**` and `ds/assets/**` of
  the package and denies its tests.
- **`prototype/`** — a page that tries a component out before any app draws it (`pnpm
  ui:prototype`, http://127.0.0.1:44900), with a small server of its own. No app mounts it. It
  shows `RollingNumber` (`public/rolling-number/`), a number whose digits roll to a new value.
  The design system has no such component yet, so an app that wants it asks the design first
  (`/ask-design`).
- **`tokens/`** — `generate.ts`, which writes `public/tokens.css` from `ds/tokens.json` and the
  composites of `ds/components/bundle.css`, each value that differs by theme as one
  `light-dark()` (`pnpm ui:tokens`), and its test, which fails while the file is behind the copy.
  It is never served.
- **The top holds only what a browser cannot load**, which is never served: `document/`
  (`Document`, the HTML shell every page stands in, handed the app's name and assets, which
  renders through the server's `ImportMap`), `csrf-field/` (`CsrfField`, which reads the request's
  token) and what draws it, `error-page/` (`ErrorPage`, the one page for 403, 404, 405 and 500,
  which the server kit's `answerWithErrorPages()` draws), `app-account-card/` (`AppAccountCard`, the
  Google account an app works as in its three states, with the form that connects it; the banner over
  the pages while it is not connected is `public/account-banner/`, the card of the mailbox beside it
  `public/mailbox-card/`), `access-add-form/`, `callout-actions-form/`, `dialog-actions-form/`, `job-detail/`, `jobs-table/`,
  `order-form/`, `ordering-items/`, `panel-sign-out/`, `toast-action-form/` and `page-toasts/`, which draws it for a toast that offers an action. `public-boundary.test.ts` holds both sides: a module under `public/`
  imports only from `public/` and the component runtime (`remix/component`), and nothing at the
  top could be loaded by a browser.
- **`favicon/`** — the magazine's `favicon.svg` and `favicon.ico`, one copy for every app, which
  the server kit's `serveFavicons()` answers at each app's root. The folder holds nothing else,
  since all of it is served.
- **`manual/`** — `manual.css`, the stylesheet of every app's static manual at `/manual`, on the
  design system's tokens and fonts (`public/tokens.css`). The asset server's fingerprinted
  addresses cannot be written into a static page, so the server kit's `serveManual()` answers it,
  `public/tokens.css` and the two fonts under `/manual/ui/` in this package's layout, and nothing
  else of the package. With `favicon/`, the only folders outside `ds/` and `public/` that a
  browser fetches.
- **`lint/`** — `plugin.ts`, the oxlint plugin every Remix app's `.oxlintrc.json` and the
  package's own load through `jsPlugins`: `vdm/no-design-system-class` fails on a `vdm-*` class
  written anywhere but `vdm-sr-only` (Component API, § A design-system component is drawn through
  the package's component). Its own file and test are exempt, since they name classes to test
  the rule. It is never served. Its `vdm/no-inline-svg` fails on an `<svg>` in JSX: only
  `public/icon-*/` and `public/vdm-logo/` draw one.

**Every icon the apps draw is a component of its own**, `public/icon-<lucide name>/`
(`IconCircleAlert` in `public/icon-circle-alert/`), so the `icon-*` folders are the list of icons
in use. Each writes its whole `<svg>`: the `viewBox`, the 2 px round stroke in `currentColor`,
`aria-hidden` and `focusable="false"`, which `IconProps` (`public/icon-props.ts`) keeps out of a
caller's reach, and `size` (16 unless given, or `1em`). **A new icon is a new folder**, with
Lucide's shapes, in the change that first draws it, and never an `<svg>` in place; a caller's
`mix` carries only what belongs to its place, such as a tone's ink or a box one line high (log
0123).

**A module belongs here** when it writes a design-system component's markup and imports nothing
from an app's domain, routes, middleware or auth. A component that knows one app stays in that
app's `app/ui/`. An app imports by file, `@vednemesicnik/ui/public/callout/component.tsx`.

**An app never writes a design-system component's `vdm-*` classes by hand**: it draws the
component from here, and one that is missing is added here first (Component API, § A
design-system component is drawn through the package's component). Neither does the package:
`vdm/no-design-system-class` (`lint/plugin.ts`) fails on a `vdm-*` class in either. A link that
is not a part of another component is one of three: `public/link/` (a text link),
`public/button-link/` (a link drawn as a button) and `public/parent-link/` (the way one level
up). A button is `public/button/` (`Button`, with the look of its wait, which keeps its label where
`isLabelKept` says so); the look of one on a
label's face, for a hidden file input, is `public/label-button/`. These, `ButtonLink` and the package's own triggers draw with
`public/button-style.ts`, a `css()` of their own instead of the design system's `vdm-btn`
classes (#1278): `variant` is how a button is drawn (solid, outline, ghost) and `tone` its
colour (neutral, primary, secondary, danger), with a solid primary unless they say otherwise,
as the design system's card _Button — provedení × tón_ draws them. They write them as
`data-variant`, `data-tone`, `data-size` and `data-full-width`, which the style reads and a test
asserts.

**A component styles itself with `css()`**, one per element, its variants and flags as data
attributes read by selectors in that one style, and writes no `vdm-*` class (Component API, § A
package component styles itself). Ported so far: `Button`; `public/status-tag/` (`StatusTag`:
`data-tone`, `data-on-tint`, `data-inline`); the page shell and navigation, which are the panel
and its parts (`data-panel`, `data-menu`, an item's `aria-current` and `data-count`,
`PanelManual`'s `data-panel-manual`, which the version under it reads),
`AppShell`'s top bar (`data-top-bar`), `Avatar`, `VdmLogo`, `Wordmark`, `BrandHead`
(`data-brand-head`) and its `BrandHeadEnd` (`data-brand-head-end`), `CardPage`, `SoloCard` (`data-solo-card`, `data-has-wordmark`) and its
sentences `SoloCardText` (`data-solo-card-text`) and `SoloCardNote` (`data-solo-card-note`,
`data-quiet`), with `SoloCardColumn` for a card that has a note under it, `ParentLink` and `Link`; content and feedback, which are `Callout`
(`data-callout`, `data-tone`) and its parts `CalloutTitle` (`data-callout-title`), `CalloutList`
(`data-callout-list`), `CalloutGroup` (`data-callout-group`) and the action row,
`CalloutActions` or `CalloutActionsForm` as a form of its own (`data-callout-actions`, one style
in `public/callout-actions-style.ts`), `EmptyState` and its parts (`data-empty-state`,
`data-empty-state-text`), `ListHeader` and its parts (`data-list-header`; `isWrapping` lets a long action stand under the
title, `data-wraps`, and an action that `needsScript` is not drawn without one, `data-needs-script`),
`CopyLinkHeader`, the island that is such a header with a button that copies one permanent address and
_Sdílet_, the address standing under it when the clipboard refuses or there is no script, the page's
`PageTitle` and `PageLead`, `DetailHeader` (`data-detail-header`, which `PageTitle` and
`StatusTag` select as their container), the detail section: `DetailSection`, named by its `DetailSectionTitle` through
context, `DetailSectionHead` and `DetailSectionActions`, the counts
`HeadingCount` and `WaitingCount`, whose ink `StateFilter` shares (`public/waiting-ink.ts`),
`TabularFigure`, a number in a table, the reading text: `Prose` (`data-prose`, the design
system's `.vdm-prose`, which styles the elements a rendered Markdown writes) with `ProseTable`
(`data-prose-table`, the scrolling frame of a wide table, a focusable region with its name) and
`PreviewFrame` (`data-preview-frame`, the dashed line of `.vdm-preview` around what is not saved
yet), the detail's rows: `DetailRows` (`data-detail-rows`, the
container their 480 px break reads) of `DetailRow`s (`data-detail-row`) with `DetailRowLabel`,
`DetailRowValue` and `DetailRowActions`, the facts inside a card, `DetailList` (`data-detail-list`)
of bare `<dt>`s and `<dd>`s, `BlockFoot` (`data-block-foot`), the quiet line under a
block, `ChangeTint` (`data-changed`, `data-overhang`), a block that just changed,
the background jobs' screens, `jobs-table/` (`JobsTable`) and `job-detail/` (`JobDetail`) at the
top, since their _Spustit teď_ carries the token, with `JobsBanner`, `JobsSummary` and their words
in `public/job-labels.ts`,
`StateFilter` (an item's `aria-current`, a count's `data-attention`), `Pagination` over links
(`data-size`, the current page's `aria-current`, a step's `data-step` and `data-disabled`), the table: `Table` (`data-table`, which its
rows and bands select as their container, and `data-framed` for a short, closed list), `TableRow` (`data-head`, `data-muted`, `data-last`,
`data-selected`, `data-changed`), `TableBand` (`data-table-band`, `data-last`,
`data-selected`), `TableRowTitle`, with or without a link, which `isFocused` puts the focus on, and `TableActionsHeader`; `MarkedInView`, the island
that brings the row of a focused title into sight after a page change (`data-marked-block` on a block that is no `TableRow`, with `MARKED_BLOCK_ROOM` in its style on a phone); `History`
(`data-history`) and `HistoryItem` (`data-history-item`, `data-history-time`,
`data-history-event`, `data-history-who`); and the toast with its parts
(`data-toast`, `data-tone`, `data-leaving`, `data-closed`, `data-toast-action`,
`data-toast-close`) and the stack the apps put them in, `ToastStack` with its regions
`ToastAlerts` and `ToastStatuses` (`data-toast-stack`), the slot it stands in, `ToastSlot`
(`data-toast-slot`), and `PageToasts` (`page-toasts/`, at the top), the one report a request
left for the page, drawn in all of them with the app's tallest toast and, when it offers one, its
action as a form, with the toast of a failed page change above it; forms and actions, which are `Dialog`
(`data-dialog`, `data-dialog-backdrop`) and its parts `DialogTitle`, `DialogBody`
(`data-dialog-body`), `DialogText` (`data-dialog-text`) and the action row, `DialogActions` in a
form that wraps the whole dialog or `DialogActionsForm` as a form of its own
(`data-dialog-actions`, one style in `public/dialog-actions-style.ts`), and its way out,
`DialogCancel` (`data-dialog-cancel`, which `PendingSubmit`'s `cancel` carries too) that Esc
presses through the island `DialogDismiss` the dialog draws first in its backdrop, `ActionMenu` (a
`<details data-action-menu>`, so it opens before and without the runtime, its items'
`data-tone`; `keepsScroll` leaves the window where it is after an action), `Badge` (`data-tone`, `outline` for a property such as _Sdílený_), `CopyButton` (`data-copy-button`, `data-code`) and `CopyButtonFace`, its label and _Zkopírováno_ in one width (a cell's `data-off`), which `CopyLinkHeader` draws too,
`SendLinkRow` (`data-send-link-row`), the row where a `CopyButton`'s value and button stand beside a `ShareButton`,
`RequiredLegend` and the field: `Field` (`data-field`) with its parts `FieldLabel`
(`data-field-label`), `FieldInput` and `FieldTextarea` (`data-invalid`, `data-locked`, the
input's `data-code`; the lock is `public/field-lock.ts`, which a redraw during a wait keeps), its hint and its error, `FieldError` with the design system's icon
(`data-field-hint`, `data-field-error`, `data-replaced-by-no-answer`) and its marks
(`data-field-required`, `data-field-optional`),
`SharedHint` for one hint under two fields (`data-shared-hint`),
`FieldRow` (`data-field-row`, which `Field` selects as its container) for a form of one field with
its submit beside it in `FieldRowEnd`,
`FieldGroup` (`data-field-group`) and `FieldGroupLegend` (`data-field-group-legend`),
`RepeatedFields` (`data-repeated-fields`), the same field several times over, with
`RepeatedFieldHead` (`data-repeated-field-head`), an item's label with its _Odebrat_,
`RepeatedFieldsCard` (`data-repeated-fields-card`) with its `RepeatedFieldsCardTitle`
(`data-repeated-fields-card-title`) for an item of more fields, and
`RepeatedFieldsLimit` (`data-repeated-fields-limit`) in place of the button that adds,
`RepeatedRows` (`data-repeated-rows`, `needsScript` where its buttons work by a script only) for
repeated fields that are compared down a column, with `RepeatedRowsGrid`
(`data-repeated-rows-grid`), the tracks its rows share, `RepeatedRowsColumns`
(`data-repeated-rows-columns`), their names, and `RepeatedRow` (`data-repeated-row`) with its
`RepeatedRowFact` (`data-repeated-row-fact`), `RepeatedRowMore` (`data-repeated-row-more`) and
`RepeatedRowRemove` (`data-repeated-row-remove`), and
`RadioTileGroup` (`data-radio-tile-group`) and `RadioTile` (`data-radio-tile`, an answer's
`data-tone`, `yes`, `maybe` or `no`, on the chosen tile), `RadioRowGroup`
(`data-radio-row-group`) of `RadioRow`s (`data-radio-row`) with `RadioRowTag`
(`data-radio-row-tag`) and `RadioRowDetail` (`data-radio-row-detail`), for a choice made by what
stands under its name, the overview's `VoteCell`
(`data-vote-cell`, `data-tone`: an answer, the calendar's `free` or `busy`, or `unknown`), the
`Tally` (`data-tally`) of how a group stands at one option, with `TallyCount` and `TallyOpen`
(`data-tally-count`, `data-tone`: `free`, `busy` or `unknown`), `TallyNote` (`data-tally-note`) in
their place and the names under the row, `TallyWho` (`data-tally-who`), and
`SegmentedChoice` (`data-segmented-choice`) of `SegmentedChoiceOption`s
(`data-segmented-choice-option`), `Check` (`data-check`, its hint `data-check-hint`), a checkbox
with a hint under its label, `isRow` (`data-row`) for one of a list, and the chips: `Chip` (`data-chip`, `data-tone`) with `ChipNote`
(`data-chip-note`) and `ChipRemove` (`data-chip-remove`), and `ChipInput` (`data-chip-input`), a
combobox of chips whose parts are `ChipInputBox`, `ChipInputText`, `ChipInputListbox`,
`ChipInputOption` (`data-create` on the last row that invites a typed address) and
`ChipInputEmpty` (`data-chip-input-*`); `FieldInput` takes the native `date`, `time` and `number`
types too, and `FieldSelect` is a native select drawn as the field's input; `SearchField`, the island
of a search over a list, sent by Enter and, with `SEARCH_WHILE_TYPING_MARK` on its form, while it is
typed into, whose `resultText` a screen reader hears once the list has changed; the access list of a Settings: `AccessHeading`
(`data-access-heading`, which `AccessLead` follows closely), `AccessLead`, `AccessList` of
`AccessRow`s with `AccessWho` (`data-access-who`), `AccessGroupIcon` (`isEveryone` for a row
everybody signed in shares), `AccessText`, `AccessName`, `AccessYou`, `AccessMeta`, `AccessEnd`
and `AccessNote` (`data-access-note`, a sentence on a line of its own under the row), and at the
top `access-add-form/` (`AccessAddForm`, the Účet/Skupinu switch whose labels and hints follow
`data-kind`, or the account field alone with `isAccountOnly`); the cards of the accounts an app works with: `AccountList` of `AccountCard`s with
`AccountCardHead`, `AccountCardName`, which divides the address at its `@`, `AccountCardText`,
`AccountCardAction` and `AccountCardHint`; the links of a signpost: `ListBox` (`data-list-box`, a framed
card whose width a `LinkRow` reads) with its `ListBoxHead` and `ListBoxTitle`, `LinkList` of
`LinkListItem`s (a label, its description and where it leads, in `public/link-text-style.ts`,
with a `badge` at that line's end, `data-link-list-item-row`),
`LinkRow` (`data-link-row`, keyed by its `id`) with its `LinkRowText` and `LinkRowActions`
(`data-link-row-actions`, which drop under the label below 480 px), and `OrderButton`
(`data-order-button`), _Výš_ or _Níž_ of a list being ordered, which stays focusable at
the list's end (`isAtEnd`, `aria-disabled`); the short list whose order somebody decides:
`OrderList` of `OrderRow`s (keyed by their `id`, `data-changed`) with `OrderRowText`, whose
`OrderRowTitle` breaks after a slash and `OrderRowDetail` stands under it, `OrderRowFact`
(`data-order-row-fact`, under the text below 480 px of the list) and `OrderRowEnd`, and `OrderingList`,
the same list being ordered (`public/order-words.ts` has its words): rows with `isOrdered` (`data-ordered`),
each of an `OrderRowLead`, the text and `OrderRowMoves` (`data-order-row-moves`) around an `OrderForm`
(`order-form/`, at the top), whose _Výš_ and _Níž_ work without script and whose move the server kit's
`order.server.ts` reads; over them the island `OrderDrag` drags a row by its grip, for a pointer alone,
and sends that same form with the place it was let go at (`data-dragging`, `data-lifted`,
`data-order-slot`); an app draws all of it with `OrderingItems` (`ordering-items/`, at the top) from its items
and the move the server kit's `takeMove()` hands it, which says where focus lands and what a screen reader hears
(log 0214); the cards of a dashboard: `Dashcards`
(`data-dashcards`, the grid a wide card's span reads) of `Dashcard`s (`data-dashcard`, the whole
card one link, its `data-state` `zero` or `unavailable`, its item's `data-wide`) with
`DashcardSource`, `DashcardCount` (`isMissing`, a dash only the eye reads) and its `DashcardUnit`,
`DashcardLabel` with the arrow, `DashcardBar`, `DashcardMeta` (`data-late`) and `DashcardAge`,
each after the source starting with a comma only a reader hears; `EmailAddress`, an address drawn as text, which breaks before its `@`, then before
its ending, wherever a list, a table cell or a dialog shows one; the wait for the server, `WaitLine` (`data-wait-line`, its
`data-place`, `edge` or `window`); the upload of a file: `DropZone` around a hidden file input
(`data-over`, `data-invalid`, `data-wrapping`, `data-usable-without-script`) with `DropZoneDrop`, its
words for a mouse, `FileRow` (`data-file-row`, `data-record` for a stored one), a file by its name and size, and the island `FileField`,
one file sent with its form, of both and `FileInput` (`public/file-size.ts` has the size's words), `UploadStatus` (`data-upload-status`) with its
`UploadStatusCancel`, `PaperPhoto` (`data-paper`), the island of a photo of a sheet, whole on a tinted ground, with a sentence in its place when it does not load, and `ImageTileFailText`, the sentence on a tile whose file failed; and the
queue
of messages that wait for a decision, `Queue` (`data-queue`) of `QueueItem`s (`data-queue-item`,
`data-settled`) with their parts `QueueItemHead` (`data-queue-item-head`, which `StatusTag`
selects as its container), `QueueItemQuote` (`data-queue-item-quote`, `data-clamped`,
`data-parts`) and in one that `hasParts` `QueueItemOwn` (`data-queue-item-own`), the sender's words, and
`QueueItemQuoted` (`data-queue-item-quoted`), an e-mail quoted among them, `QueueItemMore`, `QueueItemSent` (`data-queue-item-sent`) of `QueueItemReply`s
(`data-queue-item-reply`), `QueueItemActions` (`data-queue-item-actions`) and the reply form in
their place, `QueueItemCompose` (`data-queue-item-compose`). The field's hint
and error are props of `Field`, since its control names them before they render, and its id is
the component's own unless the page reaches the control by a key of its own. Two
inputs that a message can appear above take such an `id` each: it is the field's `data-rmx-key` too,
without which the runtime, updating the page in place, leaves what was typed in one to the other. **The error never
replaces the hint**, as the design system decided on 7 Dec 2026: a field draws its label, the
control, the error and then the hint, which a caller passes whether there is an error or not; a
group draws its legend, its hint, its error and then its fields or choices, so the error stands
where focus on the group lands, however long the group is.

## Commands

Here in `packages/ui`, or from the root as `pnpm ui:<name>`:

```sh
pnpm typecheck        # tsc --noEmit
pnpm test             # remix test --type server
pnpm tokens           # public/tokens.css from ds/tokens.json (tokens/generate.ts)
pnpm prototype        # the page that tries a component out (prototype/)
pnpm lint             # oxlint
pnpm format           # oxfmt --write
pnpm format:check
```

`remix.json`'s `test.exclude` names `node_modules/**` because it replaces the runner's default
rather than extending it.

CI runs them as `ui-*` (`.github/workflows/ui.yml`) on every PR that touches the package, and
the apps that use it run their own typecheck and suite on the same change: a component's markup
is checked by the pages that draw it.

## Rules

Publikace's rules bind this package too; read the one that applies before acting:

- **Comments** — `apps/publikace/.agents/rules/comments/RULE.md`.
- **One Topic per File** — `apps/publikace/.agents/rules/one-topic-per-file/RULE.md`.
- **Component Files** — `apps/publikace/.agents/rules/component-files/RULE.md`.
- **Component API** — `apps/publikace/.agents/rules/component-api/RULE.md`.
- **Layout Mechanism** — `apps/publikace/.agents/rules/layout/RULE.md`.
- **No Layout Shift** — `apps/publikace/.agents/rules/no-layout-shift/RULE.md`.
- **CSS Before JS** — `apps/publikace/.agents/rules/css-before-js/RULE.md`.
- **Test Mocks** — `apps/publikace/.agents/rules/test-mocks/RULE.md`.

**One `remix`.** `remix` is a peer dependency at the apps' version, so the islands hydrate on the
app's component runtime and `CsrfField` reads the app's request context. It is a dependency at
the same version too, because the image installs with `--prod`, which links no peer of a
workspace package: without it the package's imports of `remix` find nothing in production. A
test at the root (`server/shared-dependency-versions.test.ts`) holds the version, and each
app's `app/shared-packages.test.ts` holds that the app and the package resolve to the same copy.
