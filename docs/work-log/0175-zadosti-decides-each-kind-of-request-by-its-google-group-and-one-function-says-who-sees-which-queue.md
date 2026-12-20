# 0175. Žádosti decides each kind of request by its Google group, and one function says who sees which queue

- Date: 2026-12-20
- Issues: #1586, #1584

## Context

Žádosti is to hold every request of the association (#1584): accounts, then donation
confirmations (#1587), membership (#1593) and editorial-board enrolments (#1592), each decided
by different people. Until #1586 one account, `ADMIN_EMAIL`, signed in and decided everything,
and Settings only showed it (0105). The table's `kind` meant _member_ or _editor-in-chief_ of an
account request. Portál and Publikace already ask the membership script whether an address is in
a group, through the server kit's group answers (0169, 0172).

## Outcome

- **The kinds of request are the code's** (`apps/zadosti/app/domain/request-kinds.ts`): an ID,
  the queue's words, whether the administrator always decides it, and Portál's card. Only
  `account` exists; the column holds the ID with no `CHECK`, so the next kind needs no rebuild.
  The account's member/editor-in-chief is `account_role`.
- **Each kind's group is set in Settings** by the administrator, and every change is kept with who
  made it. The account kind may have no group; any other needs one.
- **One function says who sees what**, `app/auth/access.server.ts`: per kind _decides_, _not_ or
  _unknown_. Every page, action, Settings, the session's check and both APIs read it. The
  administrator always decides accounts and nothing else by that right. A group the script does
  not know is a no, as Portál counts it; only a failure is _unknown_, and an unknown kind shows
  nothing but a strip. A kind not decided answers 404.
- **Everybody who signs in is a row of `people`**, which decisions, events, group changes name;
  `administrators` stays as the history of `ADMIN_EMAIL`.
- **The membership endpoint is optional in production.** Without it no group can be saved and the
  account queue is the administrator's alone, so the first deploy needs no new secret.

This changes the direction of 0105: the administrator still comes from the deployment, but
Settings now writes, and people other than the administrator sign in.

## What follows

- A new kind is a definition in `request-kinds.ts`, its form and its queue's columns; access,
  Portál's card and Settings' row follow from the definition.
- The status API stays about account requests only; a kind that needs one gets its own contract.
- Each kind's public path is not decided here; the second kind's form (#1587) decides the scheme,
  and `/?from=…` keeps leading to the account form.
- The current state is in [apps/zadosti/docs/architecture.md](../../apps/zadosti/docs/architecture.md)
  § Data model and [apps/zadosti/docs/security.md](../../apps/zadosti/docs/security.md)
  § Signing in, and who sees what.

## Turned down

- **Groups as deployment variables**: a change of who decides would be a deploy, and nothing would
  keep who could decide when.
- **A table of kinds**: a kind brings code (a form, columns, words), so a row alone could not add
  one.
- **403 for a kind not decided**: it would tell a member of one group that another kind's request
  exists.
- **`unknown-group` as unsure**: a group the script does not know never answers yes, so waiting on
  it would only hide the queue for good.
- **Group deciders as rows of `administrators`**: `reconcile` keeps that table to `ADMIN_EMAIL` and
  would prune them at every start.
