# 0105. Účty has one administrator, named by the deployment and reconciled at every start

- Date: 2026-12-02
- Later: 0175
- Issues: #1189, #1174

## Context

Účty's first design (product decisions 1 and 6, 30 Nov 2026) kept a list of administrators that
the administrators edited in Settings, seeded from `INITIAL_ADMIN_EMAIL`, and a notice address
stored in a `settings` table. The design project drew the adding, removing and changing as
`20g`–`20j`. But acting on a request takes Google's Admin console, which needs a Workspace
administrator, and the estate keeps that right in one account, `admin@` (product decision 4).
There was nobody to add or remove, and a group as the notice address would have had one member.

## Outcome

`ADMIN_EMAIL` names Účty's one administrator, and its address is also the notice address and the
Reply-To of the e-mails saying how a request ended. At every start `createUcty` makes the
`administrators` table match the variable in one transaction: nobody listed adds it, another
address listed is marked removed and its sessions deleted, the same address changes nothing.
Production refuses to start without it. The `settings` table is dropped, and Settings only shows
the address. The table of administrators stays, because a decision names who made it.

## What follows

Changing who administers is a change of the Fly secret, which restarts the machine and signs the
old account out; no request can do it, so a stolen session cannot add anybody. Publikace keeps
its own model: `INITIAL_ADMIN_EMAIL` seeds a list its administrators edit, and the kit's
`initialAdminEmail()` stays for it. A reason to revisit is a second person who must decide
requests without `admin@`'s rights, which would bring back a list, or a group, and its design.
The current state is [apps/ucty/docs/product.md](../../apps/ucty/docs/product.md) § Decisions and
[apps/ucty/docs/architecture.md](../../apps/ucty/docs/architecture.md).

## Turned down

- **The editable list and notice address in Settings** (`20g`–`20j`): screens and write paths for
  a list that has one member by policy, and a way for a stolen session to add an administrator.
- **A group as the notice address**: with one administrator it has one member, and checking a
  group's membership needs Apps Script.
- **Seeding once, as Publikace does**: the variable would stop mattering after the first start,
  and replacing the account would need a way to edit the list, which is what was dropped.
