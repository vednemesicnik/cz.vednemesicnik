# 0239. A standing orders run files every missing PDF, and a returned e-mail is matched by address too

- Date: 2026-12-29
- Issues: #1982, a part of #1952

## Context

Fakturace moved its background work onto the server kit's recorded jobs. Two of its jobs could fail
with nobody noticing.

A standing order's number, invoice and date were one transaction already, so no crash issued an invoice
twice. The PDF is made after it, by a call that takes seconds. A process that died in between left an
invoice without a PDF, and no later run looked for it.

A returned e-mail was matched by the invoice's number in the subject of the notice, among this year's
invoices, and its time was read in a shape the script never sends. `SCRIPT__Mail__Bounces` hands over
the notice's own subject, and Gmail's is _Delivery Status Notification (Failure)_, without a word of
the message that failed. So hardly any real notice would have marked an invoice.

## Outcome

- **Every run of the standing orders files the PDF of each invoice the scheduler issued that has none**,
  whenever it was issued. One it could not file makes the run failed and is named in it. An invoice a
  person issued is left to the person, who saw the filing fail.
- **The key of a render is made of the document's content**, not of the new row's id. A run that takes
  over after a crash asks for the same render and gets the file the first one made, for the six hours
  the script remembers a key.
- **A returned e-mail is matched by the number first, and then by the address and the time**: it is the
  one invoice e-mailed to that address in the six days before. When there are two, nothing is marked.
- **A notice older than the latest e-mail about the invoice says nothing of it**, or a failure of the
  first try would mark an invoice sent again since.
- **Every signed call keeps its second try**, which no other app has: Fakturace measured that `/exec`
  answers 404 to about one call in seven while the script works, and the keys make a repeat harmless. Every
  measured 404 came when `fetch` followed the script's redirect by itself, so the calls through
  `app/gas/signed-request.server.ts` follow it by hand. The kit's mailer, which sends the e-mails of
  every app, lets `fetch` follow it, so an e-mail may need its second try more often.

## What follows

- Several invoices sent to one customer within days, one of which comes back, stay unmarked. The way to
  decide would be the script reading the original message out of the notice, which it does not do.
- `createFakeJobControls()` and `failingWork()` are in the server kit, for the next app with recorded
  jobs.
- [apps/fakturace/docs/architecture.md](../../apps/fakturace/docs/architecture.md) § Work in the
  background describes the jobs, § Apps Script services what happens with each script.

## Turned down

- **Marking the newest of several invoices sent to a failed address**: a red tag on a delivered invoice
  sends somebody to repair an address that works.
- **Issuing the invoice only once its PDF is filed**: the document carries the number, so a number
  would be given out before anything holds it.
- **Moving the second try into the kit's calls**: no other app has measured the need, and
  the kit cannot know which of their calls may be repeated.
