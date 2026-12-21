# 0125. Schůzky asks whether someone may organise lazily, and keeps the answer ten minutes

- Date: 2026-12-09
- Issues: #1299, #1350
- Later: 0179

## Context

Only members of the organiser groups listed in Settings may create meetings
([apps/schuzky/docs/security.md](../../apps/schuzky/docs/security.md) § Domain users). Membership
is answered by `SCRIPT__Auth__Group_Membership`, one call per group. Publikace re-checks its
signed-in users' groups in the background (#1123), because its every page depends on the role.
In Schůzky only creating a meeting does, from #1350 on.

## Outcome

**Asked at sign-in and then only where a page asks** (`canOrganise(context)` in
`apps/schuzky/app/auth/organiser.server.ts`): every listed group at once, and the answer kept in
the session, for the address it was asked about. Any group answering _member_ is yes; every group
answering _not a member_ is no; both kept **10 minutes**. A "don't know" (the script unavailable,
or a group it does not know) without a _member_ is **no for 1 minute**, then asked again:
fail-closed, and not stuck closed for long.

## What follows

Removing a group from Settings, or a person from a group, takes effect within 10 minutes, as the
removal dialog says. A page that asks on every request costs at most one round of calls per
user per 10 minutes. A reason to revisit: a page drawn for everyone that shows organisers
something more, where the first answer's wait would be felt.

## Turned down

- **A background re-check, as Publikace's #1123**: nothing in Schůzky waits on the answer per page.
- **Asking on every request**: a call per listed group on every page, for an answer that changes
  rarely.
