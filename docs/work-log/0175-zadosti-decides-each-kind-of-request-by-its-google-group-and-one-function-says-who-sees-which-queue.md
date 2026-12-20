# 0175. Žádosti decides each kind of request by its Google group, and one function says who sees which queue

- Date: 2026-12-20
- Issues: #1586, #1584, #1587, #1593

## Context

Žádosti is to hold every request of the association (#1584): accounts, then donation
confirmations (#1587), membership (#1593) and editorial-board enrolments (#1592), each decided
by different people. Until #1586 one account, `ADMIN_EMAIL`, signed in and decided everything,
and Settings only showed it (0105). The table's `kind` meant _member_ or _editor-in-chief_ of an
account request. Portál and Publikace already ask the membership script whether an address is in
a group, through the server kit's group answers (0169, 0172).

The administration sat under `/admin` and the applicant's form at the root (0112): with one public
form, the public pages were the exception at the root. With a form per kind (#1587, #1593, #1592)
the public part grows by a path per kind, and the root holds none of them.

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
- **The app is signed in from its root, as Publikace is.** The administration leaves `/admin`:
  `/` leads to the first queue or the sign-in, then `/requests`, `/requests/:id` with its dialogs,
  `/settings`, `/sign-in`, `/sign-out` and `/sign-in/google/callback`. The public forms are under
  `/form/<kind>`, the account's at `/form/account`, `/form/account/code` and
  `/form/account/sent`; the later kinds take `/form/donation`, `/form/membership` and
  `/form/enrolment`, each added with its kind.
- **Only `/form/…` and `/api/…` run without a session**, the sign-in or CSRF
  (`apps/zadosti/app/middleware/sessionless.server.ts`), known by the first segment decoded with
  the kit's `firstSegmentOf()`, so `/%66orm/…` gets no session either (Publikace's #1551); the
  session cookie is `Path=/`.
- **The old paths are sent on for good** (`308`, the query kept): `/admin/…` to the same path
  without it, `/code` and `/sent` under `/form/account`, and `/` with `?from=` to
  `/form/account?from=…`. Notice e-mails link `/admin/requests/<id>` for the six months a request
  is kept, and Schůzky's e-mails carry `/?from=schuzky`. Schůzky now links `/form/account`.
- **Each kind owns its states and its actions.** `done_at` and `declined_at`, _Založeno_ and
  _Zamítnuto_, are the account's; another kind gets its own states in its own issue, once what
  produces them is designed (#1607, #1594).
- **A new request's notice goes to its kind's group address**; the account kind keeps
  `ADMIN_EMAIL`.
- **The membership endpoint is optional in production.** Without it no group can be saved and the
  account queue is the administrator's alone, so the first deploy needs no new secret.

This changes the direction of 0105: the administrator still comes from the deployment, but
Settings now writes, and people other than the administrator sign in. It reverses 0112: the
session's scope is one list of two public segments again, but read decoded, and the cookie goes
to the whole app.

## What follows

- A new kind is a definition in `request-kinds.ts`, its form and its queue's columns; access,
  Portál's card and Settings' row follow from the definition.
- The status API stays about account requests only; a kind that needs one gets its own contract.
- A new kind's form takes `/form/<kind>` with no session middleware to change: the group
  `routes.form` is the public prefix. Nothing at `/` chooses between the forms: the membership
  form must stay hidden (#1593), so every form is reached by a link that names it.
- A new kind's states and its notice address are decided in its own issue.
- The Google OAuth client takes `/sign-in/google/callback` before the deploy that moves it, and
  drops `/admin/sign-in/google/callback` after it.
- The current state is in [apps/zadosti/docs/architecture.md](../../apps/zadosti/docs/architecture.md)
  § Data model and [apps/zadosti/docs/security.md](../../apps/zadosti/docs/security.md)
  § Signing in, and who sees what.

## Turned down

- **Keeping `/admin` and putting each form at the root**: every new kind's form would be one more
  root path the administration's prefix had to avoid, and one more segment a public page listed.
- **A chooser of forms at `/`**: it would show the membership form, which stays hidden (#1593).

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
