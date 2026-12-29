# 0238. Fakturace's release gate holds its background work too, and an unchecked group lets nobody in

- Date: 2026-12-29
- Issues: #1981, a part of #1952
- Later: 0243

## Context

Fakturace moved onto the server kit's sign-in and got the entry the host starts (`createFakturace`).
Two things in it have no twin.

Its background work writes invoices and sends nobody a warning. #1953 puts the app on the server
before the go-live (#1956), while the old script still issues the association's invoices. The gate of
log 0217 answers 404 to a visitor and says nothing about work the app does by itself; Úkoly, the only
app that had it, had nothing there that could do harm.

Its pages are all behind one group. Žádosti, the nearest app with a group, keeps somebody whose
membership cannot be checked signed in and shows them no request. Here there is no page that would be
left to show.

## Outcome

- **`releaseGate()` is in the server kit**, around the app's finished `fetch`, and the app asks
  `isUnreleased()` before it starts its background work. In production Fakturace does nothing until
  the gate comes off.
- **Membership is asked on every request, and an unchecked group refuses everybody**, somebody signed
  in included. Their session stays, so the next request asks again. A group the service does not know
  counts as unchecked, since it is our mistake and no reason to tell a person they are not a member.
- **A refusal goes to the sign-in page with its reason** (`refusedRedirect()` in the kit), not through
  the silent sign-in, which would end there without a word.
- **The fakes are handed to the app as in the others** (`pnpm app:fake`), in place of variables that
  switched each service to a folder on disk. The browser tests run on the same fake app.

## What follows

- Taking the gate off (#1956) also starts the jobs, so the old script has to be stopped first.
- An outage of the membership script closes Fakturace for as long as it lasts, after the 10 minutes a
  kept answer holds.
- [apps/fakturace/docs/security.md](../../apps/fakturace/docs/security.md) says who gets in and what an
  address handed on hands over.

## Turned down

- **Letting somebody signed in stay while the group cannot be checked**, as Žádosti: they would read
  invoices nobody can say they may read.
- **Trying the jobs in production behind the gate**: a standing order would issue its invoice twice,
  here and in the old script.
- **The list of one's own sign-ins**: the shared session store keeps neither the browser nor the
  address, and no other app has it.
