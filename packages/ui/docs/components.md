# The components and modules of `@vednemesicnik/ui`

What the package already holds, by what a screen needs. Read the section that fits before drawing
something new; a component's own file says how it is used. The rules are in
[AGENTS.md](../AGENTS.md). A `data-…` name in brackets is what the component writes on its
element, which its style reads and a test asserts.

## The page and its shell

The page frames are `public/card-page/` (`CardPage`, one card in the middle of the window) and
`public/brand-head/` (`BrandHead`, the mark and the two names above a hairline) with
`public/brand-head-end/` (`BrandHeadEnd`, whose page it is, at the row's end), and the page shell
of the administrators' screens: `public/app-shell/` (the panel beside the page, the phone's top
bar and menu), the panel's parts (`public/panel/`, `public/panel-brand/`, `public/panel-nav/`,
`public/panel-item/`, `public/panel-separator/`, `public/panel-foot/`, `public/panel-user/`,
`public/panel-foot-link/` (`PanelFootLink`, a page of the person's own, among the foot's rows),
`public/panel-manual/` with the manual's address in `public/manual-path.ts`,
`public/panel-version/`), `public/page-column.ts`, the page's padding and width, and the toast's
place at the page's end: `public/toast-slot/` (`ToastSlot`, with the app's tallest toast) and
`public/toast-room.ts` (`TOAST_ROOM`, spread into the page column's `css()`, and
`toastScrollPadding`), both keyed on a toast in the slot rather than on a prop, so a toast the
browser draws there takes the same room; each app's `Layout` and `Panel` fill them.
`pairScrollPadding` there is the room of that toast above the server's.

`public/styles.css` is the one stylesheet every page links: `public/tokens.css`, the tokens and
fonts of `ds/`, `vdm-sr-only`, the wrapper of a focused message left without an outline and the
keyboard ring in forced colours, the three rules no component owns.

`public/entry.ts` starts the browser runtime on every page of every app; the server kit's
`createAppAssets()` names it as the script entry, so an app writes none (log 0217). Its
`resolveFrame` is `public/resolve-page.ts`: it shows
the app's error page after a page change, except over a page that says a failed send itself or
after a reload in the background (log 0177), and `public/error-words.ts` holds the page's
sentences.

`public/sign-in-card/` (`SignInCard`) is the card that leads into an app through Google, with a
refusal or an expired sign-in above the button. `public/signed-out-card/` (`SignedOutCard`) is the sign-in page after _Odhlásit se_: the time, a
word about the Google account still signed in, the way back in and Google's own sign-out.

## Text, forms and other shared modules

`public/typography.ts` ties the Czech of a screen (`` tied`…` ``, `keepOneLetterWords` and
`atClock`, a time with its _ve_ or _v_). `public/email-shape.ts` (`isEmailShaped`,
`EMAIL_MAX_LENGTH`) is the check of an address's shape for the server and the browser alike, and
`public/https-url.ts` (`isHttpsUrl`) of a link's.

`public/form-stamp-fields/` (`FormStampFields`, `HONEYPOT_FIELD`, `STAMP_FIELD`) draws a public
form's honeypot, which the server kit's `form-stamp.server.ts` checks.

`public/search-form.ts` holds the mark a list's `GET` search form carries to be sent while it is
typed into, and the pause before it.

`public/own-wait.ts` is the threshold, the mark and the end of a write's own wait, which every
app's islands share. `public/marked-block.ts` is what `DialogReturn` and `MarkedInView` share:
bringing the whole row of a focused control into sight.

`ByWidth` (`public/by-width/`) writes one thing in two lengths of which the window shows one, such as
a date in words and on a phone in figures, or, with `isBlock`, draws it in two shapes.

## Copying and sharing

The islands `public/copy-button/component.tsx`, `public/share-button/` and
`public/copy-link-header/`, over the copying in `public/copying.ts`. An item of an `ActionMenu` copies
too (`copyText`): it says _Zkopírováno_ in its own place through `ActionMenuCopyFace`
(`public/action-menu-copy-face/`) before the menu closes, and what the clipboard refused stands whole
and selected in `CopyByHandDialog` (`public/copy-by-hand-dialog/`), which the menu opens by itself.

`CopyButton` (`data-copy-button`, `data-code`) and `CopyButtonFace`, its label and _Zkopírováno_
in one width (a cell's `data-off`), which `CopyLinkHeader` draws too, `SendLinkRow`
(`data-send-link-row`), the row where a `CopyButton`'s value and button stand beside a
`ShareButton`.

## A page change that waits or fails

A page change that waits or fails (log 0178) is `public/page-change.ts`, its words and rules, and
three islands: `public/page-change-wait/` (`PageChangeWait`, first in every app's `Document`), the
window line and its sentence for a screen reader, which goes into the phone's menu while that is
open, through a region `AppShell` draws there; `public/page-change-failure/`
(`PageChangeFailure`), the toast that `PageToasts` draws unless a dialog stands over the page; and
`public/page-change-failure-callout/` (`PageChangeFailureCallout`), which `DialogBody` starts
with.

A dialog's form sent within the page names where its result shows with `returnMark()`
(`public/page-change-failures.ts`), which `PendingSubmit`'s `cancel` does by itself.

`public/no-answer-callout/` (`NoAnswerCallout`) is the message of a link page whose send got no
answer: an error callout inside the form, so its action is one more submit button of that form.
`public/no-answer-message/` (`NoAnswerMessage`) is the same for a server-drawn page: an island
that says it above the form, by the address the form was sent to.

## Focus after a dialog

**A closed dialog gives the focus back** (log 0190): `public/dialog-return/` (`DialogReturn`), the
island `AppShell` draws, remembers the link or the `GET` form that opened a dialog and, after
_Zpět_, Esc or the browser's Back, focuses it, its „⋯“ or the page's `<h1>`, so a page a dialog
stands over needs that heading in its `<main>` and nothing else. Its rules are
`public/dialog-opener.ts`. A page that marks a place with `autofocus` keeps it.

**A `ParentLink` goes back to where somebody stood.** `public/parent-return/` (`ParentReturn`), an
island `AppShell` draws too, makes the link a step back in the history when the page before this one
is the one it leads to, so a long page returns at its place and not at its top (log 0250). From
elsewhere and after a reload the link is a link. Its rule is `public/step-back.ts`.

## What only the server draws

`document/` (`Document`, the HTML shell every page stands in, handed the app's name and assets,
which renders through the server's `ImportMap`), `csrf-field/` (`CsrfField`, which reads the
request's token) and what draws it, `error-page/` (`ErrorPage`, the one page for 403, 404, 405, 422 and
500, a 422 with the refused rule's own sentence, which the server kit's `answerWithErrorPages()` draws), `app-account-card/`
(`AppAccountCard`, the Google account an app works as in its three states, with the form that
connects it; the banner over the pages while it is not connected is `public/account-banner/`, the
card of the mailbox beside it `public/mailbox-card/`), `administrators-section/`, `access-add-form/`,
`callout-actions-form/`, `dialog-actions-form/`, `job-detail/`, `jobs-table/`, `order-form/`,
`ordering-items/`, `panel-sign-out/`, `toast-action-form/` and `page-toasts/`, which draws it for
a toast that offers an action.

## Links, buttons, tags and icons

A link that is not a part of another component is one of three: `public/link/` (a text link),
`public/button-link/` (a link drawn as a button) and `public/parent-link/` (the way one level up).
A button is `public/button/` (`Button`, with the look of its wait, which keeps its label where
`isLabelKept` says so); the look of one on a label's face, for a hidden file input, is
`public/label-button/`. These, `ButtonLink` and the package's own triggers draw with
`public/button-style.ts`, a `css()` of their own instead of the design system's `vdm-btn` classes
(#1278): `variant` is how a button is drawn (solid, outline, ghost) and `tone` its colour
(neutral, primary, secondary, danger), with a solid primary unless they say otherwise, as the
design system's card _Button — provedení × tón_ draws them. They write them as `data-variant`,
`data-tone`, `data-size` and `data-full-width`, which the style reads and a test asserts.

`public/new-tab-mark/` (`NewTabMark`) goes last inside a link that opens a new tab: the icon, and
what a screen reader hears of it.

The tag of a state is `public/status-tag/` (`StatusTag`: `data-tone`, `data-on-tint`,
`data-inline`; in a `DetailHeaderAbout` its detail stands beside it), a property is a `Badge` (`data-tone`, `outline`
for one such as _Sdílený_).

**An icon** is a component of its own in `public/icon-<lucide name>/`, so those folders are the list
of icons in use; how one is added is in [AGENTS.md](../AGENTS.md) § Writing a component.

## Panel, top bar and cards

The panel and its parts (`data-panel`, `data-menu`, an item's `aria-current` and `data-count`,
`PanelManual`'s `data-panel-manual`, which the version under it reads), `AppShell`'s top bar
(`data-top-bar`), `Avatar`, `VdmLogo`, `Wordmark`, `BrandHead` (`data-brand-head`) and its
`BrandHeadEnd` (`data-brand-head-end`), `CardPage`, `SoloCard` (`data-solo-card`,
`data-has-wordmark`) and its sentences `SoloCardText` (`data-solo-card-text`) and `SoloCardNote`
(`data-solo-card-note`, `data-quiet`), with `SoloCardColumn` for a card that has a note under it,
`ParentLink` and `Link`.

## A line that opens more

`Disclosure` (`data-disclosure`, `data-variant`), a native `<details>` closed under one `summary`, for
what only some readers need: `link`, an offer in the look of `Link`, or `quiet`, a part of a record.
It `isOpen` from the start only for the reader's own text: one not saved, or a reply just sent.
`HistoryItem`, `QueueItemQuoted`, `QueueItemSent`, `CalloutReturned` and `JobDetail` draw theirs with
it. Not for a menu, a filter or a choice of views (`ActionMenu`, `StateFilter`, `Tabs`).

## Callouts, headers and sections

`Callout` (`data-callout`, `data-tone`) and its parts `CalloutTitle` (`data-callout-title`),
`CalloutList` (`data-callout-list`), `CalloutGroup` (`data-callout-group`),
`CalloutReturned` (`data-callout-returned`), a text that could not be saved, open to copy, and the action row,
`CalloutActions` or `CalloutActionsForm` as a form of its own (`data-callout-actions`, one style
in `public/callout-actions-style.ts`), `EmptyState` and its parts (`data-empty-state`,
`data-empty-state-text`), `ListHeader` and its parts (`data-list-header`; `isWrapping` lets a long
action stand under the title, `data-wraps`, and an action that `needsScript` is not drawn without
one, `data-needs-script`), `CopyLinkHeader`, the island that is such a header with a button that
copies one permanent address and _Sdílet_, the address standing under it when the clipboard
refuses or there is no script, the page's `PageTitle` and `PageLead`, `Tabs` (`data-tabs`) of `Tab`s,
the pages of one thing as links under its heading, `DetailHeader` and its parts (below), the detail
section: `DetailSection`, named by its `DetailSectionTitle` through context, `DetailSectionHead`
and `DetailSectionActions`, the counts `HeadingCount` and `WaitingCount`, whose ink `StateFilter`
shares (`public/waiting-ink.ts`), `TabularFigure`, a number in a table, and `Metrics`
(`data-metrics`), the figures over a list or an overview, a `<dl>` of `Metric`s (`data-metric`) with
`MetricLabel`, `MetricValue` and `MetricMeta`.

The header of one record is a `DetailHeader` (`data-detail-header`), a `<header>` under the page's
`ParentLink`. The space between the two is the page's own, 12 px in the design system unless the
app's canvas draws another. Its own width decides the layout, so it is a size container
(`detail-header`) and its parent has to stretch it. A `Dialog` stands outside it: older browsers
place what is `fixed` inside a size container from that container. In it stand:

- `DetailHeaderAbout` (`data-detail-header-about`, which `PageTitle` and `StatusTag` select as their
  container), always: the title, the state beside it, or under it when the two do not fit on one
  line, and the `DetailHeaderFacts`;
- `DetailHeaderFacts` (`data-detail-header-facts`), one line parted by „·“, left out where there is
  none. Where the first fact comes while the page is open, it stands empty from the start with
  `role="status"` and keeps its height; `isError` (`data-error`) says on it that a save failed;
- `DetailHeaderActions` (`data-detail-header-actions`), left out where there is no action: the main
  one, at most one beside it and `⋯` last, all `md` (an `ActionMenu` is `sm` unless told), the last
  button and `⋯` in an `ActionMenuGroup`. They end the title's row from 732 px and fold under the
  facts below it; a lone `⋯`, their only child, stays beside the title at every width;
- `DetailHeaderNote` (`data-detail-header-note`) in the actions' place, the one sentence for a role
  that can do nothing with the record.

What a person comes to the page for, such as the date a meeting settled on, is no fact of the header
and stands under it.

A list whose rows can be picked is a `Selection` (`data-selection`) around `SelectionFilters`, the
`SelectionBar` (`data-selection-bar`) that takes their place while a `SelectionCheck`
(`data-selection-check`) is ticked, and the list. The bar holds `SelectionBarCount`,
`SelectionBarSum`, `SelectionBarSeparator`, the actions as small outline buttons and
`SelectionBarClear`, a reset of the form the boxes belong to. The swap is CSS
(`public/selection-mark.ts`), in one row of a grid, so the list under it stays put; the count, the sum and their words are the app's. `SelectionStatus`
says the count to a screen reader and stands outside the bar, which is not there until a row is
picked.

## Reading text

`Prose` (`data-prose`, the design system's `.vdm-prose`, which styles the elements a rendered
Markdown writes) with `ProseTable` (`data-prose-table`, the scrolling frame of a wide table, a
focusable region with its name) and `PreviewFrame` (`data-preview-frame`, the dashed line of
`.vdm-preview` around what is not saved yet).

## A detail's columns and rows

`DetailLayout` (`data-detail-layout`) seats the texts of a thing, `DetailMain`
(`data-detail-main`), beside its facts, `DetailAside` (`data-detail-aside`), from 732 px of its own
width, and under that in one column in the order they are written; the look the two columns share
is `public/detail-column-style.ts`.

`DetailRows` (`data-detail-rows`, the container their 480 px break reads), a `<dl>` of
`DetailRow`s (`data-detail-row`) with `DetailRowLabel`, `DetailRowValue`, a sentence under the value,
`DetailRowText`, and `DetailRowActions`, the facts inside a card, `DetailList` (`data-detail-list`) of bare `<dt>`s and `<dd>`s, whose terms of a word
stay beside their values with `hasShortTerms`, `BlockFoot`
(`data-block-foot`), the quiet line under a block, `ChangeTint` (`data-changed`, `data-overhang`),
a block that just changed.

## Background jobs

The background jobs' screens, `jobs-table/` (`JobsTable`) and `job-detail/` (`JobDetail`) at the
top, since their _Spustit teď_ carries the token, with `JobsBanner`, `JobsSummary` and their words
in `public/job-labels.ts`.

## Filters, tables and history

`StateFilter` (an item's `aria-current`, a count's `data-attention`), an island of one line, whose row
scrolls sideways where it does not fit (`data-start` and `data-end` where it goes on, two step buttons
with a mouse), with an optional `pick` of several values as its last item, which it draws with
`StateFilterPick` and which sends them in a `GET` form. It stands in a plain block, not straight in a
column that would stretch it, and what is around it may shrink (`min-width: 0`).

`FilterMenu` (`data-filter-menu`), an island over a `<details>`, asks one question about a list behind
a button that says its answer, _Rok: 2026_, and answers it by a link. It stands in a `FilterBar`
(`data-filter-bar`), the row of what a list is narrowed with, where a `FilterBarSearch` gives the
`SearchField` its room. **Which control filters a list**: the one question of up to five answers that never change is a `StateFilter`; a question
whose answers grow with the data, and every further question, is a `FilterMenu`. A `StateFilter`'s `pick` of several values is for one more
answer to its own question, as whose tasks a board shows. Both draw their
options with `public/filter-option-style.ts`.

`Pagination` over links
(`data-size`, the current page's `aria-current`, a step's `data-step` and `data-disabled`), the
table: `Table` (`data-table`, which its rows and bands select as their container, and
`data-framed` for a short, closed list), `TableRow` (`data-head`, `data-muted`, `data-last`,
`data-selected`, `data-changed`), `TableBand` (`data-table-band`, `data-last`, `data-selected`),
`TableRowTitle`, with or without a link, which `isFocused` puts the focus on, and
`TableActionsHeader`; `MarkedInView`, the island that brings the row of a focused title into sight
after a page change (`data-marked-block` on a block that is no `TableRow`, with
`MARKED_BLOCK_ROOM` in its style on a phone); `History` (`data-history`) and `HistoryItem`
(`data-history-item`, `data-history-time`, `data-history-event`, `data-history-who`, a person through `PersonName` or the source of what nobody did by hand), with a second
line for whom else the event touched (`data-history-detail`) and a text it carries, in a
`Disclosure` (`data-history-more`).

## A board of cards

`Board` (`data-board`), a row of `BoardColumn`s as wide as the page gives it, which scrolls sideways
where they do not fit; its page is `WIDE_PAGE_COLUMN` (`public/page-column.ts`), and its height the
caller's `mix`. A `BoardColumn` is named by its `BoardColumnTitle` through context, in a
`BoardColumnHead` that stays in sight over the scrolling `BoardList`, or over `BoardEmpty`, the
sentence of a column without a card; its count is a `HeadingCount`, and what can be done with the
whole column a `BoardColumnTool`, a link at the head's end. `BoardColumnFoot` is a line that stays in
sight at its end.

`TaskCard` with its parts `TaskCardTitle`, the link to the task, `TaskCardMeta` of a
`TaskCardNumber` and a `TaskCardDue` (`data-late`), where a `WaitingCount` says that the task waits
for somebody, `TaskCardPeople`, an `AvatarStack` (`data-avatar-stack`, which `Avatar` selects as
its container) beside the names in words, and `TaskCardActions` (`data-task-card-actions`), whose
small buttons have a 44 px tap area on a phone. `isMovable` shows a dotted tab over the card while a
mouse is on it, and `isChanged` (`data-changed`) the slab of a change.

A script that drags the cards writes the attributes of `public/board-marks.ts` and draws nothing of
it: the board, the column under the card (`data-drop`, `data-lands-first`, `data-waiting`), the
`<li>` the card lands after and the card itself (`data-lifted`, `data-away`) take their looks from
them. `BoardRefusal` is the sentence by a card the column does not take.

## Toasts

The toast with its parts (`data-toast`, `data-tone`, `data-leaving`, `data-closed`,
`data-toast-action`, `data-toast-close`) and the stack the apps put them in, `ToastStack` with its
regions `ToastAlerts` and `ToastStatuses` (`data-toast-stack`), the slot it stands in, `ToastSlot`
(`data-toast-slot`), and `PageToasts` (`page-toasts/`, at the top), the one report a request left
for the page, drawn in all of them with the app's tallest toast and, when it offers one, its
action as a form, with the toast of a failed page change above it. A report's `id` becomes the
toast's `data-rmx-key`: without it the runtime keeps the element of the toast before, already faded
out, and the new words are never seen.

## Dialogs and actions

`Dialog` (`data-dialog`, `data-dialog-backdrop`) and its parts `DialogTitle`, `DialogBody`
(`data-dialog-body`), `DialogText` (`data-dialog-text`) and the action row, `DialogActions` in a
form that wraps the whole dialog or `DialogActionsForm` as a form of its own
(`data-dialog-actions`, one style in `public/dialog-actions-style.ts`), for a third button in it
`DialogActionsAside` (`data-dialog-actions-aside`) at the row's start and `DialogActionsPair`
(`data-dialog-actions-pair`) around the other two, which stay together where the row wraps, and its way out,
`DialogCancel` (`data-dialog-cancel`, which `PendingSubmit`'s `cancel` carries too) that Esc
presses through the island `DialogDismiss` the dialog draws first in its backdrop, `ActionMenu` (a
`<details data-action-menu>`, so it opens before and without the runtime, its items' `data-tone`;
`keepsScroll` leaves the window where it is after an action; `size` `md` with `opensFrom` `group`
for one at the end of a page's buttons, inside an `ActionMenuGroup` with the last of them,
`data-action-menu-group`, from whose left edge the menu opens, or from the right one at the end of a
`DetailHeader`'s row).

What an action needs to know before it runs is asked in a dialog, and a small thing is edited in a
`FormDialog`. There is no split button and no panel that edits in place (log 0241).

`DialogSubject` is the first thing in a question's body: the name of what it asks about over its
address. `DialogRecord` (`data-dialog-record`) stands there for a record without one: its name over
what tells it apart, such as an amount and a day. `form-dialog/` (`FormDialog`), at the top, is a dialog that is one form, 480 px wide; its
title, body and actions go between its tags.

`public/pending-submit/` (`PendingSubmit`) is the submit of a form that says it is on its way and
locks the form meanwhile, its selects too (which keys one refuses is `public/select-lock.ts`), with the way back beside it (`cancel`).

## Fields

`RequiredLegend` and the field: `Field` (`data-field`) with its parts `FieldLabel`
(`data-field-label`), `FieldInput` and `FieldTextarea` (`data-invalid`, `data-locked`, the input's
`data-code`; the lock is `public/field-lock.ts`, which a redraw during a wait keeps), its hint and
its error, `FieldError` with the design system's icon (`data-field-hint`, `data-field-error`,
`data-replaced-by-no-answer`) and its marks (`data-field-required`, `data-field-optional`),
`CharacterCount` (`data-character-count`), a hint with how much of a limited text is written,
`CountedTextarea`, an island of a whole field that counts while a person types, for a form the
server draws, optional or required (the length is `public/kept-text.ts`, which the server checks by too), `SharedHint` for one hint under two fields (`data-shared-hint`), `FieldRow` (`data-field-row`,
which `Field` selects as its container) for a form of one field with its submit beside it in
`FieldRowEnd`, `GroupAddressField`, the address of a Google group in a dialog of Settings,
`FieldGroup` (`data-field-group`) and `FieldGroupLegend`
(`data-field-group-legend`), `RepeatedFields` (`data-repeated-fields`), the same field several
times over, with `RepeatedFieldHead` (`data-repeated-field-head`), an item's label with its
_Odebrat_, `RepeatedFieldsCard` (`data-repeated-fields-card`) with its `RepeatedFieldsCardTitle`
(`data-repeated-fields-card-title`) for an item of more fields, and `RepeatedFieldsLimit`
(`data-repeated-fields-limit`) in place of the button that adds, `RepeatedRows`
(`data-repeated-rows`, `needsScript` where its buttons work by a script only) for repeated fields
that are compared down a column, with `RepeatedRowsGrid` (`data-repeated-rows-grid`), the tracks
its rows share, `RepeatedRowsColumns` (`data-repeated-rows-columns`), their names, and
`RepeatedRow` (`data-repeated-row`) with its `RepeatedRowFact` (`data-repeated-row-fact`),
`RepeatedRowMore` (`data-repeated-row-more`) and `RepeatedRowRemove` (`data-repeated-row-remove`).
Rows with a text that needs the whole width of a narrow list are `isNamed` (`data-named`): the text's
field stands in `RepeatedRowWide` (`data-repeated-row-wide`) and every field carries its column's name in
`RepeatedRowName` (`data-repeated-row-name`), which shows where the names above the rows go.

A caller passes `Field` its hint and its error as props, the hint whether there is an error or
not, and gives an `id` of its own to each of two inputs that a message can appear above. Why is in
[AGENTS.md](../AGENTS.md) § Writing a component.

## Choices, votes, chips and search

`RadioGroup` (`data-radio-group`) of `Radio`s (`data-radio`), a dial and a word or two each, for a
few short choices side by side; `RadioTileGroup` (`data-radio-tile-group`) and `RadioTile` (`data-radio-tile`, an answer's
`data-tone`, `yes`, `maybe` or `no`, on the chosen tile), `RadioRowGroup` (`data-radio-row-group`)
of `RadioRow`s (`data-radio-row`) with `RadioRowTag` (`data-radio-row-tag`) and `RadioRowDetail`
(`data-radio-row-detail`), for a choice made by what stands under its name, the overview's
`VoteCell` (`data-vote-cell`, `data-tone`: an answer, the calendar's `free` or `busy`, or
`unknown`), the `Tally` (`data-tally`) of how a group stands at one option, with `TallyCount` and
`TallyOpen` (`data-tally-count`, `data-tone`: `free`, `busy` or `unknown`), `TallyNote`
(`data-tally-note`) in their place and the names under the row, `TallyWho` (`data-tally-who`), and
`SegmentedChoice` (`data-segmented-choice`) of `SegmentedChoiceOption`s
(`data-segmented-choice-option`), `Check` (`data-check`, its hint `data-check-hint`,
its box from `public/check-input-style.ts`, as the options of a `StateFilter`'s pick have), a checkbox
with a hint under its label, `isRow` (`data-row`) for one of a list, and the chips: `Chip`
(`data-chip`, `data-tone`) with `ChipNote` (`data-chip-note`) and `ChipRemove`
(`data-chip-remove`), and `ChipInput` (`data-chip-input`), a combobox of chips whose parts are
`ChipInputBox`, `ChipInputText`, `ChipInputListbox`, `ChipInputOption` (`data-create` on the last
row that invites a typed address) and `ChipInputEmpty` (`data-chip-input-*`); `FieldInput` takes
the native `date`, `time` and `number` types too, and `FieldSelect` (`data-field-select`) is a native select drawn as
the field's input with an arrow of its own; `SearchField`, the island of a search over a list, with a magnifying glass before the text and a
cross that empties it after, sent by Enter and, with `SEARCH_WHILE_TYPING_MARK` on its form, while
it is typed into, whose `resultText` a screen reader hears once the list has changed. **Every search
of every app is this field with that mark**, so none of them waits for Enter or has a button.

## A Settings page

Every app's Settings is one page, drawn by the design system's `components/Settings/`. Its column is
`Settings` (`data-settings`), 640 px wide with 28 px between its children, in this order:

1. a `Callout` about the whole page, when there is one, above the title;
2. the `PageTitle`, without a sentence under it;
3. a `DetailSection` for each part: who gets in (groups, then people), what only this app has,
   _Účty ‹aplikace›_, _Úlohy na pozadí_, which is `JobsSummary`, and last _Změny Nastavení_, which is
   `SettingsChangesSummary` and is left out before the first change.

A section whose content has a page of its own, as the last two have, is `LinkedSection`
(`public/linked-section/`): the link beside its heading and one sentence under it.

A `DetailSection` that stands straight in `Settings` draws the hairline over itself and the 24 px
under it, so a page or a component around a section passes no `mix` for it. In a section stand its
`DetailSectionTitle`, in a `DetailSectionHead` when `DetailSectionActions` stand beside it, one
`AccessLead` under it, and the content. A section with more lists than one heads each with
`SettingsListHead`, an `<hgroup>`, around an `AccessHeading` and, where the list needs a word, its `AccessLead`.

**What a section holds is one of these**, and an app gives them only words, addresses and actions:

- a **Google group**, or something that has one: an `AccessRow` with `AccessGroupWho`, further
  `AccessMeta` lines as its children, then `AccessEnd` with its actions and, when something is to be
  said about the group, an `AccessNote` with a `Callout`. A list whose rows may have two actions is
  `AccessList stacksActions`. An app that asks the membership service about its groups only once the
  page stands draws the note hidden with `unknownGroupMark()` (`public/unknown-group-mark.ts`),
  gives the row a `data-rmx-key` and mounts one `UnknownGroupsCheck`
  (`public/unknown-groups-check/`), which shows the note and announces it (log 0227);
- **one value** set for the app: a `DetailRow` in `DetailRows`, its action `outline` while the value
  is missing and `ghost` once it is set. A `Callout` about the value stands under the list.
  What only a service outside the app knows about it is asked once the page stands, by a `NoticeCheck`
  (`public/notice-check/`), which draws the callout and announces it;
- a **named account**: an `AccessRow` with `AccessAccountWho`, what the row says of the account as its
  children, then `AccessEnd`. One that administers the app is `AdministratorRow`,
  which says the day the right was given; one the deployment names has no day and stays an
  `AccessRow` with an `AccessAccountWho` without children;
- the **administrators**, where an app names them one by one: `administrators-section/`
  (`AdministratorsSection`), the whole section with the form that adds one. The server kit's
  `administratorRows()` makes its rows from the app's list;
- the **app's accounts**: `AccountsSection`, with the `AppAccountCard` and the `MailboxCard` as its
  children. The server kit's `accountCard()` fills the first;
- the **action** of a group, a value or a named account is `SettingsAction`, one word on the screen and the thing after it for a
  screen reader (_Upravit_ and _sekci Redakce_, _Odebrat_ and _správce: Tomáš Dvořák_).

Its dialogs are of two kinds. `question-dialog/` (`QuestionDialog`, 360 px) asks before something is
taken away: its `act` (_Odebrat skupinu_) is both the title and the red button, and the name stands in
its body. `FormDialog` (480 px) sets something, with `GroupAddressField` where that is a group.

The page _Změny Nastavení_ at `/settings/changes` is `SettingsChanges` whole, with the sections and the
changes from the app; `SettingsChangeLine` words one change from the field's name and gender
(`SettingsField`), a long text only by its name, with the former wording in the row's `more`, and
`SettingsMemberLine` an address put on a list or taken off it and `SettingsAccountLine` the app's account
connected. Its words are in `public/settings-changes-labels.ts`, and what it draws comes from the
server kit's `settings-changes/`. A row's `detail` says what happened to a picked thing later outside
the app.

Each app's suite holds the order and that every section is named by its heading, with
`readSectionHeadings` of the server kit.

## A Settings' access list and accounts

The access list of a Settings: `AccessHeading` (`data-access-heading`, which `AccessLead` follows
closely), `AccessLead`, `AccessList` (`data-stacks-actions`) of `AccessRow`s with `AccessWho` (`data-access-who`),
`AccessGroupWho` (`public/access-group-who/`), the
whole of it for a Google group, `AccessAccountWho` (`public/access-account-who/`), the same for a named account, `AccessGroupIcon` (`isEveryone` for a row everybody signed in shares), `AccessText`, `AccessName` (`href`
for a row of something with a page of its own),
`AccessYou`, `AccessMeta`, `AccessEnd` (`data-access-end`) and `AccessNote` (`data-access-note`, a sentence on a line
of its own under the row), and at the top `access-add-form/` (`AccessAddForm`, the Účet/Skupinu
switch whose labels and hints follow `data-kind`, or the account field alone with
`isAccountOnly`); `AdministratorRow`, one administrator of such a list with the day they were added and, where it is known, who added
them, and at the top `administrator-removal-dialog/` (`AdministratorRemovalDialog`), the question before one
is removed, whose first sentence every app says and whose `whatStays` is the app's; the cards of the accounts an app works with: `AccountList` of `AccountCard`s
with `AccountCardHead`, `AccountCardName`, which divides the address at its `@`,
`AccountCardText`, `AccountCardAction` and `AccountCardHint`.

## A signpost's links

The links of a signpost: `ListBox` (`data-list-box`, a framed card whose width a `LinkRow` reads)
with its `ListBoxHead` and `ListBoxTitle`, `LinkList` of `LinkListItem`s (a label, its description
and where it leads, in `public/link-text-style.ts`, with a `badge` at that line's end,
`data-link-list-item-row`), `LinkRow` (`data-link-row`, keyed by its `id`) with its `LinkRowText`
and `LinkRowActions` (`data-link-row-actions`, which drop under the label below 480 px), and
`OrderButton` (`data-order-button`), _Na začátek_, _Výš_ or _Níž_ of a list being ordered, which
stays focusable at the list's end (`isAtEnd`, `aria-disabled`).

## A short list of records

The few records of one person under a heading: `RecordList` (`data-record-list`) of `RecordRow`s
(`data-record-row`), each wholly one link, with `RecordRowTitle`, `RecordRowMeta` (its passed due day
`RecordRowLate`, a text under the facts `RecordRowNote`, which keeps its line breaks) and, only where
the rows differ by it, `RecordRowTag` around a `StatusTag`. A record that leads nowhere, of which
nothing more is left, is an `UnlinkedRecordRow` (`data-unlinked`) of the same parts.

A `Table` whose rows carry actions is on a phone a `PhoneList` (`data-phone-list`) of `PhoneRow`s
(`data-phone-row`, `data-muted`), drawn beside the table and shown below 768 px in its place
(`ByWidth` with `isBlock`): a
`PhoneRowHead` of `PhoneRowTitle`, whose link covers the whole row, or plain text where the row has
nothing to open, and `PhoneRowValue`, then a
`PhoneRowFoot` of `PhoneRowAbout` (`data-phone-row-about`; a `StatusTag` or a `PhoneRowLate`, then the
facts, a label with its value in a `PhoneRowFact`) and `PhoneRowActions` (`data-phone-row-actions`), the
same actions as the table's.

## A list whose order somebody decides

The short list whose order somebody decides: `OrderList` of `OrderRow`s (keyed by their `id`,
`data-changed`) with `OrderRowText`, whose `OrderRowTitle` breaks after a slash and
`OrderRowDetail` stands under it, `OrderRowFact` (`data-order-row-fact`, under the text below 480
px of the list) and `OrderRowEnd`, and `OrderingList`, the same list being ordered
(`public/order-words.ts` has its words): rows with `isOrdered` (`data-ordered`), each of an
`OrderRowLead`, the text and `OrderRowMoves` (`data-order-row-moves`) around an `OrderForm`
(`order-form/`, at the top), whose _Výš_ and _Níž_ work without script and whose move the server
kit's `order.server.ts` reads; over them the island `OrderDrag` drags a row by its grip, for a
pointer alone, and sends that same form with the place it was let go at (`data-dragging`,
`data-lifted`, `data-order-slot`); an app draws all of it with `OrderingItems` (`ordering-items/`,
at the top) from its items and the move the server kit's `takeMove()` hands it, which says where
focus lands and what a screen reader hears (log 0214). A list long enough to be tens of rows asks for
_Na začátek_ too, by `hasMoveToStart`.

## Dashboard cards

The cards of a dashboard: `Dashcards` (`data-dashcards`, the grid a wide card's span reads) of
`Dashcard`s (`data-dashcard`, the whole card one link, its `data-state` `zero` or `unavailable`,
its item's `data-wide`) with `DashcardSource`, `DashcardCount` (`isMissing`, a dash only the eye
reads) and its `DashcardUnit`, `DashcardLabel` with the arrow, `DashcardBar`, `DashcardMeta`
(`data-late`) and `DashcardAge`, each after the source starting with a comma only a reader hears.

## Addresses, waits and uploads

`EmailAddress`, an address drawn as text, which breaks before its `@`, then before its ending,
wherever a list, a table cell or a dialog shows one; the wait for the server, `WaitLine`
(`data-wait-line`, its `data-place`, `edge` or `window`); the upload of a file: `DropZone` around
a hidden file input (`data-over`, `data-invalid`, `data-wrapping`, `data-usable-without-script`)
with `DropZoneDrop`, its words for a mouse, and `DropZoneThumb` (`data-drop-zone-thumb`), the
picture it holds, `FileRow` (`data-file-row`, `data-record` for a stored
one), a file by its name and size, and the island `FileField`, one file sent with its form, of
both and `FileInput` (`public/file-size.ts` has the size's words), `UploadStatus`
(`data-upload-status`) with its `UploadStatusCancel`, `PaperPhoto` (`data-paper`), the island of a
photo of a sheet, whole on a tinted ground, with a sentence in its place when it does not load,
and `ImageTileFailText`, the sentence on a tile whose file failed.

## A queue of messages

The queue of messages that wait for a decision, `Queue` (`data-queue`) of `QueueItem`s
(`data-queue-item`, `data-settled`) with their parts `QueueItemHead` (`data-queue-item-head`,
which `StatusTag` selects as its container), `QueueItemQuote` (`data-queue-item-quote`,
`data-clamped`, `data-parts`) and in one that `hasParts` `QueueItemOwn` (`data-queue-item-own`),
the sender's words, and `QueueItemQuoted` (`data-queue-item-quoted`), an e-mail quoted among them,
`QueueItemMore`, `QueueItemSent` (`data-queue-item-sent`) of `QueueItemReply`s
(`data-queue-item-reply`), `QueueItemActions` (`data-queue-item-actions`) and the reply form in
their place, `QueueItemCompose` (`data-queue-item-compose`).
