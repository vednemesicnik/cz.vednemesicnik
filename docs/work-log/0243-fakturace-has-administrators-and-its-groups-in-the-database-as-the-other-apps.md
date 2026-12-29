# 0243. Fakturace has administrators and its groups in the database, as the other apps

- Date: 2026-12-29
- Issues: #2010, a part of #1991

## Context

Fakturace took the one Google group that got in from its deployment and had no administrators (log
0238). The reason given was that every page is an invoice, a customer or a setting, so there was nothing
to divide. Two things followed that no other Remix app has: a mistyped or deleted group locked everybody
out until somebody changed a variable, and anybody inside could change the bank account every new
invoice prints.

## Outcome

- **`INITIAL_ADMIN_EMAIL` names the first administrator**, and only a start with none in the database
  needs it. The others and the groups are kept in the database and changed in Settings.
- **Being an administrator and being a member are two rights.** Settings open to the first, invoices,
  customers and one's own signature to the second, and neither brings the other.
- **An administrator always reaches Settings**, whatever the groups say. An unchecked group still opens
  no invoice to anybody, as log 0238 has it.
- **An administrator outside the groups is refused in place**, with the way to Settings, as Publikace
  refuses a proofreader. A member at an address of Settings gets a 404, as in Portál and Úkoly.
- **The list of an app's groups is one store of the server kit** (`createListedGroupStore`), which
  Publikace and Schůzky use too. Who may do what stays with each app.
- **A test walks the route map** as each kind of person, so an address added without a guard fails.

## What follows

- A section of Settings writes only its own part of what is stored and checks the administrator in the
  same transaction, so two sections saved at once both stay. Who changed what is #1993.
- `app/ui/shared-look/` gives a shared section the design system's sizes back on a page that has
  Fakturace's own. It goes with #1954, when the page stands on `packages/ui` whole.
- [apps/fakturace/docs/security.md](../../apps/fakturace/docs/security.md#who-gets-in) says who gets in
  and what each right opens.

## Turned down

- **Letting every administrator read the invoices**: whoever looks after access need not see what
  customers owe, and Portál divides it the same way.
- **An administrator's yes to issuing, cancelling or writing off**: in no app is the daily work the
  administrator's, and the history says who did it.
