# 0147. Schůzky's e-mails are keyed by their notice, leave eight at a time and carry no calendar

- Date: 2026-12-14
- Later: 0152, 0166
- Issues: #1302

## Context

#1302 gave Schůzky's e-mails their templates and the real mail service (log 0145). Three things stood in
the way that the issue had only in part:

- the keys of an invitation, a change of dates and a cancellation used the invitee's id. SQLite gives
  the id of a deleted invitee to the next one, so somebody invited in place of a removed person could
  have their e-mail dropped as a repeat;
- e-mails went one after another while the page waited. One send takes the mail service a few seconds,
  so 59 invitations take longer than the minute after which the proxy closes a silent connection;
- the canvas (`10b`, `14h`) draws beside a date what the reader's calendar says of it.

## Outcome

- **Every key is `{key}:{kind}:{noticeId}`.** `notices.id` is `AUTOINCREMENT`, so it is never given
  twice, and each e-mail has exactly one row there.
- **Eight e-mails leave at a time.** A page starts none later than 30 seconds after its first; what is
  left is recorded as failed, like any e-mail the service did not take. The reminders, which nobody
  waits for, have no such limit: a voter skipped in the morning would have no later day.
- **No e-mail carries free/busy.** The app stores none, and an e-mail would keep it in a mailbox for
  good; it would also ask for the calendar of everybody invited before anything is sent.
- **An e-mail names the time zone only at a date to vote on** (_18:00–19:30 SEČ_), in place of the
  drawn sentence _Časy jsou pražské._, which nobody says. A confirmed date needs none: the reader's
  calendar shows it in their own time.

## What follows

- An e-mail that is to be sent again as the same one keeps its notice's row; a new row is a new e-mail.
- Eight at a time stays well under the 30 runs Apps Script allows one account at once. A meeting
  larger than 60 people, or a slower service, is the reason to move sending out of the request.
- The mail service has to remember a key for 3 days (vednemesicnik/SCRIPT\_\_Mail\_\_Send#64).
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § E-mail.

## Turned down

- **A random part in each key**: a second attempt would need it stored, and the notice's id already
  does the same.
- **Sending after the page has answered**: the organiser would not learn on that page which
  invitations did not leave, and a restart in the middle would leave them to nobody.
