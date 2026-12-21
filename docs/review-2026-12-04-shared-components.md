# Review of how the Remix apps draw the design system, 4 Dec 2026

Do the Remix apps draw the design system through components, or do they write its `vdm-*`
classes by hand? This review read `apps/publikace/app`, `apps/ucty/app` and `packages/ui` on
`feat/1238-applicant-wait-and-no-answer`. It counts what #1238 moves into `packages/ui/public/`
(`no-answer-callout`, `no-answer-message`, `page-change-failures.ts`, `PendingSubmit` with `size`,
`ghost` and the scope lock) as already shared. `apps/web` is out of scope: it is React and has
its own components. Links (`vdm-link`, `vdm-btn` on `<a>`, `vdm-parentlink`) are being moved onto
`Link`, `ButtonLink` and `ParentLink` in their own change; this review lists them only under
[Links the link change should check](#links-the-link-change-should-check).

**Method.** A script listed every `vdm-*` class in the `.tsx`/`.ts` sources and the element it
lands on. Tests and `packages/ui/ds/` were left out. A second pass listed the elements that carry
both a `vdm-*` class and a `mix`/`style`, and every `css()` block that sets colour, weight or size.
Every finding below was read in its file. A _site_ is one hand-written element of a component,
counted by its first line. Line numbers are those of this branch.

**What `packages/ui` offers today:** `Avatar`, `AppShell`, the `Panel*` parts, `CsrfField`, `Dialog`,
`DialogTitle`, `EmptyState` (+ title, text), `ListHeader` (+ title, action), `SignInCard`,
`StateFilter`, `StatusTag`, `TableRow`, `TableRowTitle`, `ToastActionForm`, `VdmLogo`, `Wordmark`;
in `public/`: `ActionMenu`, `Callout`, `CalloutParts`, `CopyButton`, `MenuButton`, `NewTabMark`,
`NoAnswerCallout`, `NoAnswerMessage`, `PendingSubmit`, `SelectedField`, `Toast` (+ text, detail,
close, action link). It has no button, no field, and no part of a Callout or a Dialog beyond the
root and the title.

## The ranking

Ranked by the number of hand-written sites and by the risk that copies drift apart. _Drift seen_
means the copies already disagree. _In the package_ says what `packages/ui` already has.

| Rank | Component                                                                      | Sites (Publikace / Účty)                                                      | Drift seen                                                                                    | In the package                                    |
| ---- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1    | [`Field` and its parts](#c-01-field-and-its-parts)                               | 7 / 5 fields, 3 / 1 field groups, 0 / 1 radio group                           | `aria-describedby`/`aria-invalid` paired by hand in every field; Účty has a local `field()` helper | no (only `SelectedField`, an island with its own markup) |
| 2    | [`RequiredLegend`](#c-02-requiredlegend)                                         | 5 / 2                                                                         | **three wordings; Účty's applicant form hides the star from a screen reader**                 | no                                                |
| 3    | [`Button` and one pending submit](#c-03-button-and-one-pending-submit)           | 36 `<button>` + 1 `<span>` + 1 `<summary>` / 1; 9 spinners; 5 locking cancels | five copies of the pending wait; three of the locking _Zrušit_                                | `PendingSubmit` only                              |
| 4    | [Callout parts](#c-04-callout-parts)                                             | 28 titles, 10 action rows, 5 lists, 3 groups / 1 title, 1 action row          | 22 titles move the DS's 2 px to 4 px inline; Účty's keeps 2 px                                | `Callout` (root only)                             |
| 5    | [Dialog parts](#c-05-dialog-parts)                                               | 26 texts, 16 action rows / 4 texts, 3 bodies, 3 action rows                   | inline `style` on 4 texts; a class-string map (`PLACEMENT_CLASSES`)                           | `Dialog`, `DialogTitle`                           |
| 6    | [Toast stack and the toast's room](#c-06-toast-stack-and-the-toasts-room)          | `Toasts` + `Layout` / `Layout`                                                | Účty's stack lacks `TOAST_STACK_ATTRIBUTE`; the slot geometry copied                          | `Toast` parts, `toast-stack.ts`                   |
| 7    | [Page frames](#c-07-page-frames)                                                 | `Document`, sign-in frame, link-page head, 2 sign-in texts / `Document`, `CardPage`, request head, 4 sign-in texts | logo 28 vs 30 px, paddings differ                                          | `SignInCard` (no text parts)                      |
| 8    | [Table root, actions header and History](#c-08-table-root-actions-header-and-history) | 4 table roots, 2 bands, 4 hidden _Akce_, 1 title without a link, 1 history / 1 table root, 1 history | a row title with an inline `fontWeight: 500`                                    | `TableRow`, `TableRowTitle`                       |
| 9    | [Components an island cannot load](#c-09-components-an-island-cannot-load)       | `StatusTag` copied into an island, `ActionMenu` hand-written, 3 badges / —   | the copy says why: “an island loads nothing outside `public/`”                                | `StatusTag`, `ActionMenu` (outside the reach)      |
| 10   | [Restyled by `css()`](#c-10-restyled-by-css)                                     | 5 section headings, 6 lead paragraphs, 4 counts / 1 heading, 1 lead          | lead at 15 or 16 px, line height 1.5 or 1.6; `.vdm-detail-section__title` never used          | no                                                |
| 11   | [`QueueItem`](#c-11-queueitem)                                                   | 4 files, 33 class tokens / —                                                  | —                                                                                             | no                                                |

## C-01 Field and its parts

A field is a label, a control, a hint and an error, tied together by ids. Every site writes all
four by hand, together with `aria-describedby` and `aria-invalid` and the switch between
`vdm-field__input` and `vdm-field__input--error`. This is the pairing the `component-api` rule says a
component must own ("Never ask the caller for an id"). Účty wrote a local `field()` helper inside
the page to avoid repeating it, which is a component in disguise.

| Where                                                                                                                                 | What                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `apps/ucty/app/actions/request/request-page.tsx:118-175`                                                                              | `field()` helper: label, required mark, input, error, hint, ids               |
| `apps/ucty/app/actions/request/request-page.tsx:256`                                                                                  | textarea field with `vdm-field__optional`                                     |
| `apps/ucty/app/actions/request/request-page.tsx:222`                                                                                  | a hint shared by two fields, with a `css()` `marginTop: -12px`                |
| `apps/ucty/app/actions/request/request-page.tsx:232-252`                                                                              | `vdm-fieldgroup` + `vdm-radiogroup--tile` + `vdm-radio--tile`                 |
| `apps/ucty/app/actions/request/code-page.tsx:154-180`                                                                                 | the code field                                                                |
| `apps/ucty/app/actions/admin/requests/request-page.tsx:257`, `:376`                                                                   | the decision dialogs' fields                                                  |
| `apps/publikace/app/actions/issues/group-fields.tsx:29`, `:59`                                                                         | group name and note                                                           |
| `apps/publikace/app/actions/settings/settings-page.tsx:487`, `:842`                                                                    | settings fields (`:487` restyled with `fieldStyle`)                           |
| `apps/publikace/app/actions/links/artworks/public/artworks-form.tsx:599`, fieldsets at `:893`, `:926`                                      | island                                                                        |
| `apps/publikace/app/actions/links/public/article-form.tsx:274` (fieldset)                                              | island                                                                        |
| `apps/publikace/app/ui/public/answer-compose/component.tsx:181`                                                                        | island; adds `vdm-field__input--locked` by hand                               |
| `apps/publikace/app/ui/public/author-cards/component.tsx:144`                                                                          | island                                                                        |
| `packages/ui/public/selected-field/component.tsx:48`                                                                                   | the package's own field island writes the same markup again                   |
| `packages/ui/public/pending-submit/component.tsx:21`, `:88`                                                                            | finds fields by `vdm-field__input` to lock them                               |

**Proposed API** (in `packages/ui/public/`, so islands can load it). It is a compound: the root
owns the ids through `handle.id`, or through `name` when there is one, and passes them to the
parts by context.

```tsx
<Field name="email" error={errors.email} isRequired>
  <FieldLabel>Kontaktní e-mail</FieldLabel>
  <FieldInput autocomplete="email" maxLength={EMAIL_MAX_LENGTH} type="email" defaultValue={…} />
  <FieldHint>Na tuto adresu se odešle kód…</FieldHint>
</Field>
```

- `Field` writes `.vdm-field` and sets `{ inputId, hintId, errorId, error, isRequired }` in context.
  `error?: string` shows the error line, which carries `replacedByNoAnswerStyle` (#1238).
- `FieldLabel` adds the required mark (`aria-hidden`) or the optional mark (`isOptional` on the root).
- `FieldInput` and `FieldTextarea` derive `id`, `aria-describedby`, `aria-invalid` and the error
  class from the context, accept `mix` for `ref`/`on` in islands, and pass the native attributes
  through.
- `FieldHint` takes its id from the context. A hint shared by two fields is
  `FieldGroupHint` inside `FieldGroup` (`fieldset.vdm-fieldgroup` + legend).
- `RadioTileGroup` / `RadioTile`, for Účty's `10a` tiles.
- `SelectedField` and `PendingSubmit`'s lock then read the same parts.

_Resolution:_ #1241. Both apps and `SelectedField` draw `Field`, `FieldLabel`, `FieldInput`,
`FieldTextarea`, `FieldGroup` with `FieldGroupLegend`, and `RadioTileGroup` with `RadioTile` from
`packages/ui/public/`, each styled with its own `css()`. Two departures from the proposal: the
hint and the error are props of `Field` (and of `FieldGroup`), not parts, since the control names
them in `aria-describedby` before a part after it could render; and the id is the component's own
unless the caller gives one, the key a link page focuses on its error, because a field's `name`
repeats on one page. A hint shared by two fields without a legend is `SharedHint`, not a
fieldset. `PendingSubmit` locks a field by `data-locked`.

## C-02 RequiredLegend

The sentence above a form that explains the star. It has seven sites with three wordings, and one
of them is an accessibility defect:

| Where                                                                                                                                                                                                   | Says                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/ucty/app/actions/request/request-page.tsx:199-205`                                                                                                                                                | _Pole označená \* jsou povinná._, star `aria-hidden`: **a screen reader hears „Pole označená jsou povinná“**                              |
| `apps/ucty/app/actions/admin/requests/request-page.tsx:296-300`                                                                                                                                         | the same sentence, star read aloud                                                                                                         |
| `apps/publikace/app/actions/links/public/article-form.tsx:256`, `links/artworks/public/artworks-form.tsx:890`, `issues/group-fix-dialogs.tsx:135`, `:263`, `issues/public/authors-form.tsx:234` | `REQUIRED_LEGEND`: _Pole s hvězdičkou jsou povinná._ (`apps/publikace/app/domain/public/article-form.ts:155`), each with a `style={{ margin: 0 }}` the DS already sets (`components.css:754`) |

**Proposed API:** `<RequiredLegend />` in `packages/ui/public/`, with no props. It writes
`p.vdm-form__legend` and the one wording the design system settles (34on3abs; ask the
copywriter if the two apps' wordings both stand). The star in the sentence is read aloud.

_Resolution:_ #1240. `packages/ui/public/required-legend/` draws the design system's wording,
which the copywriter kept (thread n25ul4vh): _Pole označená \* jsou povinná._ The star is hidden
from a screen reader, and the hidden word _hvězdičkou_ stands in its place, so a reader hears
_Pole označená hvězdičkou jsou povinná._ All seven sites draw it, without a style of their own.

## C-03 Button and one pending submit

There is no `Button` in the package. In Publikace, 36 `<button class="vdm-btn …">` are written by
hand; in Účty there is 1 (`apps/ucty/app/actions/admin/requests/request-page.tsx:311`), because it
draws its submits through `PendingSubmit`. There is also a `<span>` that looks like a button
(`apps/publikace/app/actions/links/artworks/public/artworks-form.tsx:982`) and a `<summary>`
(`apps/publikace/app/actions/settings/settings-page.tsx:385`, see C-09).

The 38 sites are in
`issues/{article-fix-dialogs,detail-page,group-fix-dialogs,issue-parts}.tsx`,
`issues/public/{authors-form,group-edit-actions}.tsx`, `links/artworks/{page,public/artworks-form}.tsx`,
`links/public/article-form.tsx`, `proofreading/queue-page.tsx`, `review/public/queue-card-submit.tsx`,
`settings/{settings-page,jobs/job-page,jobs/jobs-page}.tsx`, and in `ui/public/`
`answer-compose`, `author-cards`, `folder-check`, `pending-actions` and `share-button`.

**The wait of a submit is written five times.** Each copy has its own spinner
`<span aria-hidden="true" class="vdm-spinner">` and its own pending label (9 spinners). Three of
them also have their own locking _Zrušit_: a ghost link that becomes a disabled ghost button.

| Where                                                                          | What it is                                                                                          |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `packages/ui/public/pending-submit/component.tsx:138-149`, `:199-206`           | the shared one: delayed by `WAIT_DELAY_MS`, locks fields, scope                                      |
| `apps/publikace/app/ui/public/pending-actions/component.tsx:59-100`             | **a near-copy of `PendingSubmit`**: immediate, adds `accessibleLabel` and `returnMark`, locks no field |
| `apps/publikace/app/actions/issues/public/group-edit-actions.tsx:55-100`        | the same again, with a label that switches between _Uložit_ and _Přejmenovat_                        |
| `apps/publikace/app/ui/public/answer-compose/component.tsx:240-270`             | the same, beside a waitline                                                                         |
| `apps/publikace/app/actions/issues/public/authors-form.tsx:248-270`             | the same                                                                                            |
| `apps/publikace/app/actions/links/public/article-form.tsx:213`, `:309-322`; `links/artworks/public/artworks-form.tsx:852`, `:1007`; `ui/public/folder-check/component.tsx:167` | a spinner inside a hand-written submit, with the form's own state |

**Proposed API**, in `packages/ui/public/button/component.tsx`, so that islands can load it:

```tsx
<Button emphasis="primary" size="sm" type="submit" isPending={isPending} pendingLabel="Ukládá se…">
  Uložit
</Button>
```

- `emphasis: 'danger' | 'ghost' | 'outline' | 'primary'`, `size?: 'lg' | 'sm'`, `isFullWidth?`.
  These are looks of the same markup, so they are props (`component-api`).
- `isPending` draws the spinner and `pendingLabel`, and disables the button. `type` defaults to
  `'button'`. `mix` and the native attributes (`name`, `value`, `disabled`, `aria-*`) pass through,
  so islands keep their `on()`/`ref()`.
- `PendingSubmit` is then built on `Button` and takes what `PendingActions` adds: `accessibleLabel`,
  a `returnMark` on its cancel, and `delay: 'own-wait' | 'none'`. `PendingActions`,
  `group-edit-actions` and `answer-compose` draw `PendingSubmit` or `Button`.
- The locking _Zrušit_ is a link kind of its own: see
  [Links the link change should check](#links-the-link-change-should-check).

_Resolution:_ #1231 for the wait of a submit. `PendingActions` and `group-edit-actions` are gone,
and their sites, `answer-compose` and `authors-form` draw `PendingSubmit`, which takes
`accessibleLabel`, the return mark of its `cancel`, and `changedLabel` for a label that follows a
field. No `delay` prop: every wait starts after `WAIT_DELAY_MS`. An island around the submit follows
the wait through `PENDING_WAIT_EVENT`. The spinners inside hand-written submits (the last row) and
`Button` stay with #1242. #1242 adds `Button` (`isPending` and `pendingLabel` draw the spinner) and
`LabelButton` for the drop zone's face, and every button of both apps draws through them, but the
settings' `<summary>`, which goes with its hand-written action menu to #1248 (C-09). Its look is
two props, not the one `emphasis` sketched above: `variant` (solid, outline, ghost) and `tone`
(neutral, primary, secondary, danger), which the design system draws in every combination
(its card _Button — provedení × tón_). It styles itself with `css()` from the start, as #1278
asks, so `Button`, `ButtonLink`, `LabelButton` and the package's triggers write neither `vdm-btn`
nor `vdm-spinner`.

## C-04 Callout parts

`Callout` is used everywhere, but its parts are written by hand. There are 29 titles
(`p`/`strong.vdm-callout__title`), 11 action rows, 6 lists and 3 groups.

- **Titles:** Publikace `issues/detail-page.tsx:824, 908, 1059, 1211, 1577, 1802`,
  `issues/group-fix-dialogs.tsx:254`, `issues/issue-parts.tsx:302`, `issues/overview-page.tsx:506, 536`,
  `issues/public/authors-form.tsx:202, 219`, `links/article-page.tsx:123`,
  `links/artworks/page.tsx:150, 188, 195`, `links/artworks/public/artworks-form.tsx:837, 845, 877`,
  `links/public/article-form.tsx:207, 239`, `proofreading/queue-page.tsx:310`,
  `review/queue-card.tsx:129`, `review/review-page.tsx:166`, `settings/jobs/job-page.tsx:148`,
  `ui/final-version-dialog/component.tsx:60`, `ui/public/answer-compose/component.tsx:232`,
  `ui/public/page-change-failure-callout/component.tsx:77`. Účty
  `actions/admin/requests/request-page.tsx:505` (a `<strong>`).
- **Action rows** (`vdm-callout__actions`): Publikace `issues/detail-page.tsx:1218, 1784`,
  `issues/issue-parts.tsx:71` (a class-string map), `links/artworks/public/artworks-form.tsx:850`,
  `links/public/article-form.tsx:211`, `settings/jobs/job-page.tsx:168`,
  `ui/account-banner/component.tsx:36`, `ui/jobs-banner/component.tsx:28`,
  `ui/public/folder-check/component.tsx:148` (a form), `ui/public/page-change-failure-callout/component.tsx:81`.
  Účty `admin/requests/request-page.tsx:509` (a form). The package's own `Callout` docblock tells the
  caller to write `<div class="vdm-callout__actions">` by hand (`packages/ui/public/callout/component.tsx:16`).
- **Lists and groups:** `issues/issue-parts.tsx:293, 306, 316, 319`, `issues/public/authors-form.tsx:222`,
  `links/artworks/public/artworks-form.tsx:880`, `links/public/article-form.tsx:242`,
  `settings/jobs/job-page.tsx:159, 160`.

**Drift:** 22 Publikace titles carry `style={{ margin: '0 0 4px' }}`, and 3 more carry `margin: 0`
or a condition. The design system sets `margin: 0 0 2px` (`components.css:1090`), and Účty's
title keeps that. The same Callout title therefore stands 2 px further from its text in
Publikace. Either 4 px is right and belongs in the design system, or the inline style goes.
That is a question for `/ask-design`.

**Proposed API:** `CalloutTitle`, `CalloutList`, `CalloutGroup` and `CalloutActions` (a `div`),
plus `CalloutActionsForm` (`action`, with `CsrfField` inside, like `ToastActionForm`). Each is a
part with its own folder in `packages/ui/public/`. `Callout`'s docblock then names the parts.

_Resolution:_ #1243. Both apps draw `CalloutTitle`, `CalloutList`, `CalloutGroup` and
`CalloutActions` from `packages/ui`, and `CalloutActionsForm` for an action row that is a form of
its own; it lives outside `public/` because it draws `CsrfField`, so Publikace's folder-check
island, which posts with a token of its own, puts `CalloutActions` inside its own form. The
design system settled the title at 4 px above its sentence and 0 px as a callout's last line;
no title carries an inline style.

## C-05 Dialog parts

`Dialog` and `DialogTitle` are shared, but the body, the paragraphs and the action row are not.

- `vdm-dialog__text`: 26 sites in Publikace (`issues/article-fix-dialogs.tsx` ×3,
  `issues/detail-page.tsx` ×3, `issues/group-fix-dialogs.tsx` ×6, `issues/issue-parts.tsx` ×6,
  `issues/overview-page.tsx` ×1, `issues/public/authors-form.tsx` ×1, `settings/settings-page.tsx` ×4,
  `ui/final-version-dialog/component.tsx` ×2) and 4 in Účty
  (`admin/requests/request-page.tsx`). Inline styles on 4 of them: `group-fix-dialogs.tsx:260`,
  `overview-page.tsx:568`, `settings-page.tsx:602`, `:616`.
- `vdm-dialog__actions`: 16 in Publikace (9 of them on a `<form>`: `article-fix-dialogs.tsx:95, 126`,
  `detail-page.tsx:1592, 1660`, `group-fix-dialogs.tsx:140, 172, 201, 268`,
  `issue-parts.tsx:72` (map), `258, 390, 424`, `overview-page.tsx:579`, `authors-form.tsx:248`,
  `settings-page.tsx:633, 872`, `final-version-dialog/component.tsx:82`) and 3 in Účty
  (`admin/requests/request-page.tsx:304, 417, 458`).
- `vdm-dialog__body`: Publikace has `DialogBody` (`apps/publikace/app/ui/public/dialog-body/component.tsx:27`),
  with the failed page change's Callout inside. Účty writes it by hand three times
  (`admin/requests/request-page.tsx:294, 411, 448`). **A second app needs it**, which by the
  root `AGENTS.md` rule moves it into the package.

**Proposed API:** `DialogBody`, `DialogText`, `DialogActions` and `DialogActionsForm` (`action`,
`method`, with `CsrfField`), in `packages/ui/`. Publikace keeps its failure Callout by drawing
`<DialogBody><PageChangeFailureCallout />…</DialogBody>` until Účty takes the page-change
mechanism too (`/discover-idea` of 4 Dec 2026, candidate 1).

_Resolution:_ #1244. Both apps draw `DialogBody`, `DialogText` and `DialogActions` from
`packages/ui`, and Publikace draws `DialogActionsForm` for an action row that is a form of its
own; it always posts, so it takes no `method`. Publikace's `PageChangeDialogBody` draws the
package's body with `PageChangeFailureCallout` first, and the Callout's region hides the older
Callout after it. #1600: `DialogBody` itself starts with that Callout, in every app.

## C-06 Toast stack and the toast's room

Both apps write the same shell: one `div.vdm-toast-stack` around two
`div.vdm-toast-stack`, one `role="alert"` and one `role="status"`. Publikace does it in
`apps/publikace/app/ui/toast/component.tsx:72-100` and Účty in
`apps/ucty/app/ui/layout/component.tsx:100-115`. Only Publikace sets `TOAST_STACK_ATTRIBUTE`, which
`otherToastClose` and the room-giving in `packages/ui/public/toast-stack.ts` look for.

Both `Layout`s also copy the toast's room: `mainWithToastStyle`, `TOAST_SLOT`, `toastSlotStyle`,
`emptyToastSlotStyle` and `TOAST_SCROLL_PADDING`, with comments that cite each other's design
anchors (`apps/ucty/app/ui/layout/component.tsx:35-82`,
`apps/publikace/app/ui/layout/component.tsx:37-130`). The only difference is Publikace's
page-change failure (`HAS_PAGE_CHANGE_FAILURE`, `TALLEST_TOAST_PAIR`).

**Proposed API:** `ToastStack` (writes the outer column with the attribute) with `ToastAlerts`
and `ToastStatuses` as its parts. A `ToastSlot` writes the sticky slot and its empty variant.
`TOAST_ROOM` exports the main column's mix, with `tallest` (px) as the app's setting.
`AppShell` stays as it is.

_Resolution:_ #1277 for the stack. Both apps draw `ToastStack`, `ToastAlerts` and
`ToastStatuses` from `packages/ui`, and Účty's stack now carries `TOAST_STACK_ATTRIBUTE` too.
#1245 for the room: both apps draw `ToastSlot` with their tallest toast and spread `TOAST_ROOM`
into their page column, from `packages/ui/toast-slot/` and `packages/ui/toast-room.ts`. The
room is keyed on a toast in the slot rather than on a prop, so Publikace's failure toast takes
it with no rule of its own; Publikace adds only the scroll padding of the pair (`32e`).

## C-07 Page frames

- **`Document`**: `apps/ucty/app/actions/document.tsx` and `apps/publikace/app/actions/document.tsx`
  are the same file except `APP_NAME`, Publikace's `head` prop and `<PageChangeWait />`. Proposed:
  `packages/ui/document/component.tsx`, with the props `appName`, `assets` (the app's
  `requestAssets()` result), `head?`, `title?` and `children`. The page-change wait is a child.
- **`CardPage`**: `apps/ucty/app/ui/card-page/component.tsx:10-23` is a byte-for-byte copy of
  `pageStyle` in `apps/publikace/app/actions/auth/sign-in-page.tsx:36-49` (its comment says “as
  Publikace's sign-in”). It has no domain, so it moves into the package.
- **Brand head** (the mark, _Vedneměsíčník_ and the app's name above a hairline):
  `apps/publikace/app/ui/link-page/component.tsx:53-68` and
  `apps/ucty/app/actions/request/request-frame.tsx:9-23`. They differ only in the mark's size
  (28 vs 30 px) and in the padding from 768 px. Proposed: `BrandHead` with `appName`, its size
  settled once with the designer.
- **`SignInCard` parts**: `p.vdm-signin__text` / `__note` are hand-written at
  `apps/publikace/app/actions/auth/sign-in-page.tsx:98, 125`, `apps/ucty/app/actions/admin/sign-in-page.tsx:57`,
  `apps/ucty/app/actions/request/code-page.tsx:148` and `apps/ucty/app/actions/request/sent-page.tsx:35, 42`.
  Proposed: `SignInText` and `SignInNote` (`isQuiet?`). The web already has `AdminSignInText`.

_Resolution:_ #1246. Publikace, Účty and Schůzky draw `Document` and `CardPage` from
`packages/ui`, each app's `actions/document.tsx` only passing its name and assets. Both brand
heads draw `BrandHead`, with the mark's size and padding settled with the designer and the name
as the mirrored wordmark. The card a page stands alone in is `SoloCard`, not a sign-in card,
since the state after signing out draws it too; its sentences are `SoloCardText` and
`SoloCardNote` (`isQuiet`), and no app writes a `vdm-signin__*` class.

## C-08 Table root, actions header and History

- **Table root** `div.vdm-table[role=table][aria-label]`, written by hand at
  `apps/publikace/app/actions/issues/overview-page.tsx:434`, `settings/jobs/jobs-page.tsx:81`,
  `issues/detail-page.tsx:1231, 1424` and `apps/ucty/app/actions/admin/requests/list-page.tsx:118`.
  Proposed: `Table` (`label`), which names the table that `TableRow` already fills.
- **Bands** `vdm-table__band` (`--last`, `--selected`): `issues/detail-page.tsx:866, 1055`.
  Proposed: `TableBand` (`isLast`, `isSelected`).
- **The hidden _Akce_ column header** `<span class="vdm-sr-only">Akce</span>`, with the same
  positioning trick explained twice: `settings/jobs/jobs-page.tsx:87`, `issues/detail-page.tsx:550, 1237, 1431`,
  `issues/overview-page.tsx:142, 442`. Proposed: `TableActionsHeader`.
- **A row title without a link:** `settings/jobs/jobs-page.tsx:92-95` writes `vdm-row__title`
  and `vdm-row__sub` by hand, with an inline `fontWeight: 500`, because `TableRowTitle` requires
  `href`. Proposed: `href` optional in `TableRowTitle`.
- **History** `ol.vdm-history` / `li.vdm-history__item` / `__time` / `__event` / `__who` is
  written by hand in both apps: `apps/publikace/app/actions/settings/jobs/job-page.tsx:185-191` and
  `apps/ucty/app/actions/admin/requests/request-page.tsx:599-619`. Proposed: `History` and
  `HistoryItem` (`time`, `who?`, the event as children).

_Resolution:_ #1247. Every table in Publikace and Účty is a `Table` (`label`) of `TableRow`s, with
`TableBand` (`isLast`, `isSelected`) for a band and `TableActionsHeader` for the hidden _Akce_.
The table holds what is hidden in its cells while it scrolls sideways, so no cell needs the
positioning trick. `TableRowTitle` takes no `href` for a row that opens nothing, and both apps'
histories are `History` and `HistoryItem`. No app writes a `vdm-table`, `vdm-row__*` or
`vdm-history*` class.

## C-09 Components an island cannot load

The package guide (`packages/ui/AGENTS.md`) says an app's asset server serves only `ds/**` and
`public/**`. Every markup-only component outside `public/` (`StatusTag`, `Dialog`, `TableRow`,
`SignInCard`, `EmptyState`…) is therefore out of an island's reach, and islands copy them by hand:

- `apps/publikace/app/ui/public/author-cards/component.tsx:208-215` copies `StatusTag` in tone
  `done`, with a comment that says why.
- `apps/publikace/app/actions/settings/settings-page.tsx:382-410` hand-writes a `details.vdm-actionmenu`
  with a `vdm-menu`, although `ActionMenu` exists. What `ActionMenu` lacks: a form item with a hidden
  value (`isAdmin`), a `danger` item and `data-rmx-document`.
- `vdm-badge` has no component: `apps/publikace/app/actions/links/article-page.tsx:105`,
  `links/artworks/page.tsx:113`, `settings/settings-page.tsx:380`.
- `apps/publikace/app/ui/public/share-button/component.tsx` imports nothing of the app. It is a
  generic island beside `CopyButton`, and the root `AGENTS.md` says a generic component goes into
  `packages/ui` from the start.

**Proposed:** move every component that imports nothing server-only under `packages/ui/public/`.
That means `StatusTag` at least, and with C-01–C-05 everything new is created there. Then add
`Badge` (`tone`), the `ActionMenu` items above, and move `ShareButton`.

_Resolution:_ #1248. Everything in `packages/ui` that a browser can load sits under `public/`,
and only `Document`, `CsrfField` and the four components that draw it stay at the top, which
`public-boundary.test.ts` holds. `author-cards` draws `StatusTag`, the link pages and Nastavení
draw `Badge` (`tone`), and Nastavení's account menu is an `ActionMenu`, whose action takes hidden
`fields`, whose items take `tone: 'danger'` and whose link takes `isDocument`; it is a
`<details>`, so it opens without the runtime too. `ShareButton` is in `packages/ui/public/`. No
app writes a `vdm-badge`, `vdm-actionmenu`, `vdm-menu`, `vdm-status` or `vdm-btn` class.

## C-10 Restyled by `css()`

Here a design-system element keeps its class, but an app's `css()` mix restyles it, or an app
redraws by hand something the design system names.

- **Section heading** `h2` at 16 px / 600, written in `css()` six times:
  `apps/publikace/app/actions/issues/detail-page.tsx:483, 494, 717, 1341`,
  `settings/settings-page.tsx:125`, `apps/ucty/app/actions/admin/settings-page.tsx:33`. The
  design system has `.vdm-detail-section` / `__head` / `__title` / `__actions`
  (`components.css`), which neither app uses. Proposed: `DetailSection`, `DetailSectionHead`,
  `DetailSectionTitle`, `DetailSectionActions`.
- **The page's lead paragraph** (`leadStyle`), with no design-system class and values that already
  differ. Publikace: `settings/settings-page.tsx:123` (15 px), `links/article-page.tsx:58`
  (16 px, 1.5), `links/artworks/page.tsx:77` (16 px), `review/review-page.tsx:70` (15 px, measure),
  `proofreading/queue-page.tsx:109` (15 px, measure), `links/link-gone-page.tsx:12` (16 px). Účty:
  `actions/request/request-page.tsx:63` (15 px, 1.6). Proposed: settle it with `/ask-design`
  (one size per kind of page), then `PageLead`.
- **A count in a heading** (`countStyle`: tertiary, weight 400, 6 px): `issues/detail-page.tsx:490`,
  `proofreading/queue-page.tsx:120`. **A waiting count** (`--state-attention-text`, 600):
  `issues/detail-page.tsx:698`, `issues/overview-page.tsx:246`, and the same values in
  `packages/ui/panel-item/component.tsx:25-28`. Proposed: `HeadingCount` and `WaitingCount`.
- **Reaching into a package component:** `issues/detail-page.tsx:516` styles
  `.vdm-copybutton__value` from outside `CopyButton`. Proposed: a `CopyButton` prop for that look
  (the value in the document font).
- **`PageTitle`**: `h1.vdm-page-title` is written by hand 12 times (Publikace 9, Účty 3:
  `admin/requests/request-page.tsx:553`, `admin/settings-page.tsx:138`, `request/request-page.tsx:192`).
  This is low risk, but it is the one place every page's heading would change.

## C-11 QueueItem

`vdm-queue` / `vdm-queue-item` (33 class tokens) appear only in Publikace:
`actions/review/queue-card.tsx:58-176`, `actions/proofreading/queue-page.tsx:125-163, 251`,
`actions/review/review-page.tsx:191`, `actions/review/public/queue-card-submit.tsx:56`,
`ui/public/answer-compose/component.tsx:139, 239` and `actions/issues/detail-page.tsx:1155`. The
review and proofreading queues draw the same card twice. By the package guide a module that writes
a design-system component and knows no domain belongs in `packages/ui`. Proposed: `Queue`,
`QueueItem`, `QueueItemHead`, `QueueItemQuote`, `QueueItemActions`. This is lower priority,
because only one app draws it.

_Resolution:_ #1250. Both queues draw `Queue` and `QueueItem` (`isSettled`) from
`packages/ui/public/`, with `QueueItemHead` (the kind, the title with or without a link, who sent
it, and the `StatusTag` as its child), `QueueItemQuote` (`isClamped`), `QueueItemMore`,
`QueueItemSent` of `QueueItemReply`s and `QueueItemActions`. The answer form is a
`QueueItemCompose`, and the issue detail's replaced versions are a `QueueItemSent`. Each styles
itself with `css()`, and no app writes a `vdm-queue*` class.

## Links the link change should check

These sites came up in this review. They are link kinds that `Link`, `ButtonLink` and
`ParentLink` alone may not cover:

- **The locking way back.** _Zrušit_ is a ghost link that becomes a disabled ghost button during
  a wait: `packages/ui/public/pending-submit/component.tsx:138-149`,
  `apps/publikace/app/ui/public/pending-actions/component.tsx:59-70`,
  `actions/issues/public/group-edit-actions.tsx:55-64`, `ui/public/answer-compose/component.tsx:256-270`,
  `actions/issues/public/authors-form.tsx:248-256`. `PENDING_LOCK_MARK` locks a link in a third
  way (Účty `10b`). C-03 proposes to keep this inside `PendingSubmit`.
- **New-tab links.** Six sites write only the hidden _(otevře se v nové záložce)_, without the
  `external-link` icon that `NewTabMark` draws (tyxr2jqk):
  `apps/publikace/app/actions/issues/detail-page.tsx:1117, 1126, 1386, 1770`,
  `packages/ui/public/action-menu/component.tsx:177` and `packages/ui/table-row-title/component.tsx:22`.
- **Links that are parts of another component:** `vdm-row__link`, `vdm-menu__item` on `<a>`,
  `vdm-toast__action`, `vdm-sidebar__item`, `vdm-statefilter__item`, the `vdm-queue-item` links
  (`apps/publikace/app/actions/review/queue-card.tsx:86, 108`) and the version link restyled with
  `versionStyle` (`apps/publikace/app/ui/panel/component.tsx:109`). They belong to their
  components, not to `Link`.

## A written rule

**Yes, and a check beside it.** Without a rule, the next screen copies whatever it finds,
`style={{ margin: '0 0 4px' }}` included. A rule alone has not held so far: `PendingActions` was
written after `PendingSubmit`.

- **Where:** `apps/publikace/.agents/rules/design-system-components/RULE.md`. Publikace's rules
  already bind `packages/ui` and Účty (root `AGENTS.md` § Agent Rules), so one file binds all
  three. List it in `packages/ui/AGENTS.md` § Rules and in Účty's guide. The root
  `.agents/rules/` would also bind the web, whose React components are another matter.
- **What it says:** a design-system component is drawn through the package's component, never by
  its `vdm-*` classes by hand. A component that does not exist yet is created in
  `packages/ui/public/` in the same change, with no copy in an app first. A part's look is changed
  in the package or in the design system, never by a `style` or `css()` on its class in an app.
  Allowed: `vdm-sr-only` and the layout utilities the design system names as such.
- **The check:** a test in each app (beside `app/shared-packages.test.ts`) fails on a `class` with a
  `vdm-` block outside `packages/ui`. It starts with an allowlist of today's sites, and each
  issue below shrinks it. Run in each app's `test` job, it keeps the count from growing back.

_Resolution:_ #1239. The rule is Component API's § A design-system component is drawn through
the package's component, which #1253 opened, and not a rule file of its own. The design system
names no layout utility, so only `vdm-sr-only` is allowed. The check is each app's
`app/design-system-classes.test.ts` on `packages/ui/hand-written-classes.ts`, counting by block
or element per file, without modifiers or comments.

## Issues

Filed on 4 Dec 2026 under the epic #1251, in the order of work the epic gives. The wait of a
submit (C-03) went into the open #1231 as a comment, since that change already replaces
`PendingActions` with `PendingSubmit`.

| Issue | Covers                                                                       | Labels              | Type | Priority | Effort |
| ----- | ---------------------------------------------------------------------------- | ------------------- | ---- | -------- | ------ |
| #1239 | the rule and the allowlist test; this review lands with it                   | `publikace`, `ucty` | Task | Medium   | Low    |
| #1240 | `RequiredLegend`, Účty's hidden star (C-02)                                  | `ucty`, `publikace` | Bug  | Medium   | Low    |
| #1231 | one `PendingSubmit` for every wait (C-03, existing issue)                    | `publikace`         | —    | —        | —      |
| #1242 | `Button` (C-03)                                                              | `publikace`, `ucty` | Task | Low      | Medium |
| #1241 | `Field` and its parts (C-01)                                                 | `publikace`, `ucty` | Task | Low      | High   |
| #1243 | Callout parts and one title gap (C-04)                                       | `publikace`, `ucty` | Task | Low      | Medium |
| #1244 | Dialog parts (C-05)                                                          | `publikace`, `ucty` | Task | Low      | Medium |
| #1245 | toast stack and the toast's room (C-06)                                      | `publikace`, `ucty` | Task | Low      | Medium |
| #1246 | page frames (C-07)                                                           | `publikace`, `ucty` | Task | Low      | Medium |
| #1247 | tables and History (C-08)                                                    | `publikace`, `ucty` | Task | Low      | Medium |
| #1248 | components islands can load, `Badge`, `ActionMenu`, `ShareButton` (C-09)     | `publikace`         | Task | Low      | Medium |
| #1249 | section headings, leads and counts, after `/ask-design` (C-10)               | `publikace`, `ucty` | Task | Low      | Medium |
| #1250 | `QueueItem` (C-11)                                                           | `publikace`         | Task | Low      | Medium |
