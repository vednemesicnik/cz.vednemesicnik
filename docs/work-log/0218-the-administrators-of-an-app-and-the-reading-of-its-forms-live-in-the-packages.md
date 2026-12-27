# 0218. The administrators of an app and the reading of its forms live in the packages

- Date: 2026-12-26
- Later: 0225
- Issues: #1845

## Context

Úkoly needs what Portál has: named administrators with the first from `INITIAL_ADMIN_EMAIL`, their
row and removal in Settings, and a form parser that answers 413 over a limit. Written per app, they
would have been second copies. The sentences had already drifted once: the drawings of Úkoly said the
administrators' texts in other words than Portál and Schůzky do.

## Outcome

- **The server kit holds the store** (`sign-in/administrators.server.ts`): the `administrators`
  table's shape, who may be added and removed, that nobody removes themselves or the last one, and
  the first administrator. Portál and Úkoly use it.
- **The kit holds the form reading too** (`middleware/read-form.server.ts`), with the limit named by
  the app: 64 KiB in Portál, 256 KiB in Úkoly.
- **`packages/ui` draws the administrator's row and the question before a removal**
  (`AdministratorRow`, `AdministratorRemovalDialog`), whose first sentence is the same everywhere; an
  app adds only what is true of it. Schůzky draws the question too.
- **The hint under the field and the toast after adding one are the kit's**
  (`administratorHint()`, `administratorAddedMessage()`) for Portál, Schůzky and Úkoly.
- **What a save says about a group the membership service refuses is the kit's `groupRefusal()`**,
  for Portál, Žádosti and Úkoly; Publikace and Schůzky go on to read the group's name from the
  answer and keep the two checks.
- **The card that leads into an app through Google is `SignInCard` of `packages/ui`** for all five
  Remix apps; an app gives its name, its note and its refusals.

## What follows

- A shared sentence of the administrators changes in one place, for every app that says it.
- Each app keeps its table, in a migration of its own, its routes and what an administrator may do.
- Úkoly's copy context quotes the sentences the apps share in full, so a drawing that says one
  otherwise is found before the code.

## Turned down

- **Schůzky on the same store and row**: its table keeps the last sign-in instead of who added the
  account, so its row says something else.
- **The 413 limit for Publikace, Schůzky and Žádosti in the same change**: they read forms without
  one today, and what each of them has to let through is a decision of its own.
