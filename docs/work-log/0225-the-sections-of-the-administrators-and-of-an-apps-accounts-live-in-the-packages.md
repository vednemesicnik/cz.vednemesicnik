# 0225. The sections of the administrators and of an app's accounts live in the packages

- Date: 2026-12-27
- Issues: #1872, part of #1868
- Later: 0249

## Context

After log 0218 the administrators' store, row and question were shared, but Portál and Úkoly still
kept a copy each of the section around them and of the steps of its three actions. Publikace, Schůzky
and Žádosti kept three copies of the section with the app's Google account and its mailbox, and of what
is said around connecting the account. The copies differed only in names and in the permission the app
asks Google for.

## Outcome

- **`packages/ui` draws both sections**: `AdministratorsSection`, and `AccountsSection` around an
  app's `AppAccountCard` and `MailboxCard`.
- **The server kit holds what the administrators' actions do** between an app's access check and its
  answer (`sign-in/administrator-steps.server.ts`), and who may be removed
  (`sign-in/administrator-rows.ts`), by which both the row and the question's address go. The routes, the middleware and the
  page drawn again after a refusal stay in the app.
- **The words around connecting an account are the kit's** (`app-account/connection-words.ts`). An app
  names the permission it asks for and what it does as the account.
- **Schůzky draws the shared administrator's row** too. Its row said the last sign-in, which log 0222
  took out of every Settings. Its table stays its own and does not hold who gave the right, so the row
  leaves that out.
- **Publikace's named account stays a row of its own**, since it need not be an administrator and has
  a menu. It shares the part that says who it is (`AccessAccountWho`).

## What follows

- An app that names its administrators gives the section its lead, its addresses and its list. One
  whose list has another shape, as Schůzky's, maps it to the kit's rows.
- What an app cannot do without its account is said by the banner over its pages, and stays in the app.
- Publikace still writes when a named account last signed in, and nothing reads it. Dropping the
  column is a migration, so an issue of its own. Schůzky's column stays: inviting people and the
  nightly deletion of accounts read it.

## Turned down

- **Schůzky's administrators in the kit's store**: they are a role of its users, who also organise and
  vote, not a table of their own.
- **One component with the access list's switch for a group and an account**: Schůzky's and
  Publikace's lists add both by one form, and the section would have needed a prop for each difference.
