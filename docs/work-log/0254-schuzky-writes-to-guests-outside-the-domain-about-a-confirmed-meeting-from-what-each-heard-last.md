# 0254. Schůzky writes to guests outside the domain about a confirmed meeting, from what each heard last

- Date: 2027-01-02
- Issues: #2108, #2110

## Context

Once a date was confirmed, only Google wrote to the people invited (log 0137). The trial of 2 Jan 2027
(log 0253) showed that it promises no e-mail: to a guest who uses Google Calendar it may add the event
without a word, and it e-mails a change or a cancellation only when that guest has those e-mails on. Such
a guest may come at the wrong time, or to a meeting that does not take place. Google has no setting of
the event that forces an e-mail.

The outcome is not always known to the organiser's request. A lost answer is settled by a later visit or
by the night's job, and somebody may move or delete the event in the calendar by hand.

## Outcome

- **The app writes to guests outside the domain** when a date is confirmed, the date or the place
  changes, the date falls with its event, and the confirmed meeting is cancelled. People on the domain
  keep Google's e-mail alone.
- **Whoever records the outcome only marks the meeting**, in the same transaction. The e-mails are made
  from the mark afterwards, by the organiser's action, a visit or the night's jobs.
- **Each e-mail is the difference between how the meeting stands and what that guest heard last**, which
  its notice keeps. Changes that meet make one e-mail, and one taken back in time makes none.
- **One that failed is not repeated.** The organiser sees the address on the meeting's page until
  something newer leaves. Only an e-mail the app never learnt the end of is sent again, under its key.
- **The e-mails count in the organiser's 300 a day and are never refused by it.**

## What follows

- A guest invited to an already confirmed meeting (#2110) has been told no date, so the same comparison
  gives them the e-mail about the confirmed one.
- A meeting confirmed before this release carries no mark: its guests hear from the app at its next change.
- A guest whom Google e-mails too gets two e-mails, and each says that the other may come.
- That Google's e-mail reaches everybody on the domain is assumed from one account. If it does not, the
  comparison works for them as well; what changes is who is asked about.

The current state is in
[architecture.md](../../apps/schuzky/docs/architecture.md#e-mail) § E-mail.

## Turned down

- **The app's e-mail to everybody invited**: people on the domain would be told twice each time.
- **Writing the notices in the transaction that records the outcome**: five places write one, each would
  have to compare what every guest knows, and a guest's new link would be lost with the process, since
  the database keeps only its hash.
- **A calendar file in the e-mail**: it would make a second event beside Google's.
- **Repeating a failed e-mail at night**: it may have arrived, and by then the organiser may have written
  to the person themselves.
