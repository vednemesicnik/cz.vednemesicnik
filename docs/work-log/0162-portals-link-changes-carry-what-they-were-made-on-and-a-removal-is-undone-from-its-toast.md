# 0162. Portál's link changes carry what they were made on, and a removal is undone from its toast

- Date: 2026-12-17
- Issues: #1501

## Context

#1501 gives Portál's sections links that the members of the association keep: added, edited,
ordered and removed with buttons that work without script. The issue asks that a change made
meanwhile be refused, but the data model of #1498 gave only a guide a `version`; a link had
none. The issue also said that "removing asks first", while the canvas (`15c`) and
`apps/portal/docs/architecture.md` had already settled a removal without a dialog, the row kept
with `removed_at` and _Vrátit_ in the toast. A toast in the Remix apps could carry no action,
and `PageToasts` sat under `packages/ui/public/`, which may not import the CSRF field a form
needs (log 0118).

## Outcome

- **A link has a `version`**, raised by every save, removal and restore. An edit and a removal
  carry it; a move carries the ids of the section in the order the person saw. The store checks
  them, and the person's right, inside one transaction: when the link, the order or the right
  changed meanwhile, nothing is written, and the page shows the links as they are now with an
  error toast that names no cause, since the app cannot tell which it was.
- **_Odebrat_ asks nothing.** The row keeps `removed_at` until Prague's day is over; the daily
  retention, a job of its own beside the session sweep, then deletes it. The toast offers _Vrátit_ as a form, and stays until the next load.
- **A page toast may carry an action**: the server kit's `PageToast` takes `action: { action,
  label }`, kept only for a local path, and `PageToasts` moved to the top of `packages/ui`
  (`page-toasts/`), where it draws `ToastActionForm`. Schůzky and Účty import it from there.
- **The signpost's list is generic**: `ListBox`, `ListBoxHead`, `LinkList`, `LinkListItem`,
  `LinkRow`, `OrderButton` and `FieldSelect` are in `packages/ui/public/`, ported from the
  canvas, since the design system has no such block yet.

## What follows

A guide's move between sections (#1502) can take the same order-seen check if guides are ever
ordered. Another app that wants an undo in a toast passes `action` to `flashToast` rather than
drawing a toast of its own. `LinkRow` keys itself by its `id`, and the move form keeps focus and
scroll (`data-rmx-reset-focus="false"`), so a keyboard user can press _Níž_ again; a list that
reorders in place needs both. Ordering the sections in Settings, which the canvas says
"comes with #1501", was left to a follow-up issue.
The current state is in `apps/portal/docs/architecture.md` § What it keeps and
`apps/portal/docs/security.md` § Who may change what. Log 0041 settled the same refusal for a
role edit in the web.

## Turned down

- **A dialog before removing**, as the issue's text said: the canvas's undo costs one click
  less for the frequent step, and a removed link can still be brought back or written again.
- **No version, the last write wins**: two members ordering one section would silently undo each
  other, which product decision 12 rules out for the guides already.
- **A toast drawn by Portál alone**: Schůzky and Účty draw the same toast from the package, and
  an action belongs to the toast, not to the app.
