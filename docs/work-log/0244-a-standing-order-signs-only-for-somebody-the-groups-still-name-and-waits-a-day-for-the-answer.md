# 0244. A standing order signs only for somebody the groups still name, and waits a day for the answer

- Date: 2026-12-29
- Issues: #2011, a part of #1991

## Context

Settings name one person who signs for the association, and every invoice a standing order issues at
night carries their name and the image of their hand. Nothing asked whether that person was still
around: somebody who left went on signing, and only they could remove the image.

## Outcome

- **The run asks the membership service about the signer before it issues.** Somebody in one of the
  groups signs. Somebody in none leaves a draft, with the reason in its history and over its content.
- **An answer that does not come is waited for.** Nothing is written, the run fails so that somebody
  hears of it, and the next one asks again in an hour. After 24 hours the invoice is left as a draft
  with that reason.
- **Nobody appointed is no obstacle**: the invoice is issued without a name, as before.
- **An administrator can remove anybody's signature**, and the appointment apart from it. The image on
  an issued invoice stays, since the document is frozen.
- **`NoticeCheck` of `packages/ui`** says beside a value what a service outside the app knows about it,
  after the page stands. Settings use it for the signer.

## What follows

- The wait is stored on the rule (`recurrence_plans.waiting_since`), counts from the first unanswered
  check and starts again when somebody else is appointed.
- Schůzky's `CalendarCheck` works the same way and can move onto `NoticeCheck`.
- [apps/fakturace/docs/product.md](../../apps/fakturace/docs/product.md#standing-orders) says what a
  rule does in each case.

## Turned down

- **Leaving a draft at the first unanswered check**: a short outage of the service would turn every
  invoice of that day into work for somebody, while an hour's delay costs nothing.
- **Issuing under the name when nobody can say**: a document is frozen once it is issued, so a hand that
  should not be there stays on it for good.
- **Issuing without a name when the signer has left**: the invoice would go out looking complete, and
  nobody would learn that somebody else has to be appointed.
- **Ending the appointment with the signature**: a person may sign by name alone, and taking away an
  image is not a decision about who signs.
