# 0122. Esc presses a dialog's own way out, and the backdrop does nothing

- Date: 2026-12-08
- Issues: #1312

## Context

A dialog in Publikace and Účty is a page at its own address, drawn by `packages/ui`'s `Dialog`
over a page `AppShell` makes `inert`, so it works with no script. It closed only through its
_Zrušit_ link or the browser's Back. A native `<dialog>` was dropped during #1278: only
`showModal()`, a script, makes one modal, and the server cannot draw one that is. The design
system's `Dialog.jsx` closed on a backdrop click and handled no key; neither app's canvas said
anything about either.

## Outcome

**Esc presses the dialog's way out**, the link that `DialogCancel` or `PendingSubmit`'s `cancel`
draws and marks `data-dialog-cancel`. The island `DialogDismiss`, which `Dialog` draws first in its
backdrop, listens on `document` and calls `click()` on that link, so Esc goes where _Zrušit_
goes, by the same page change (the runtime intercepts a scripted click as it does a real one),
with focus landing as after a click. Esc does nothing:

- while `PendingSubmit` waits, since it draws _Zrušit_ as a locked button with no mark;
- from any submit of the dialog until its answer stands (`reloadComplete`), since following the
  link would replace the write's page change, a reflexive Esc after Enter included;
- when a part inside took the key for itself (`preventDefault`, as `ActionMenu` does), during an
  IME composition, while held, or with a modifier.

**A click on the backdrop does nothing**, as the design decided (Publikace canvas, page 03c). Every
dialog of the apps confirms something or holds fields, and closing throws away what was filled
in; the backdrop takes stray hits on the 16 px edge of a phone, on its own scrollbar under a tall
dialog and at the end of a drag out of a field. The design system's `Dialog` now closes on the
backdrop only a read-only dialog, when both the press and the release land on it.

## What follows

- A new dialog draws its way out with `DialogCancel`, or with a `PendingSubmit` `cancel`; a way
  out without the mark leaves Esc doing nothing there.
  [packages/ui/AGENTS.md](../../packages/ui/AGENTS.md) lists the parts.
- A part inside a dialog that takes Esc for itself calls `preventDefault`, as `ActionMenu` does.
- The backdrop question opens again with the first read-only dialog of the Remix apps, which the
  design system closes on the backdrop.

## Turned down

- **A `cancelHref` prop and `navigate()`.** A second address beside the link's could disagree
  with it, and navigating during a write would leave it behind; pressing the link keeps one
  source and its lock.
- **`Dialog` as an island around its children.** It would hydrate every form and field of the
  dialog for one key.
- **A native `<dialog>`**, for the reason above (#1278).
