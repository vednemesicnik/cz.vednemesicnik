# 0144. Schůzky sends an unconfirmed timed e-mail again under its key, and decides by the day

- Date: 2026-12-14
- Issues: #1360, #1428

## Context

The job _Připomínky_ is the first that sends e-mails. A run can be made up for late in the day, cut off
halfway or started by hand after a failure (log 0143), and the mail service may take an e-mail without
the app hearing of it. Nobody may get the same e-mail twice, and nobody may be left out for good.

## Outcome

- **The notice is the memory.** Each e-mail has a row written before it leaves. `sent` never goes
  again; `failed` goes again on the next run, and so does `pending` after 15 minutes. It keeps its row,
  so its idempotency key stays and the mail service can drop a repeat. A notice's id is never reused
  (`AUTOINCREMENT`), since the key is made of it.
- **The day decides, not the hour.** A reminder says _tomorrow_, so it goes any time on the day before
  the deadline and never after it.
- **The organiser is asked to choose only while there is something to choose**: every 2 days until the
  last proposed date has begun, then nothing until the warning on the 14th day.
- **The warning before an automatic cancellation goes out in the morning**, not from the night job that
  cancels. The night job asks for a warning `sent` on an earlier day, so a late or failed one delays
  the cancellation.
- **The automatic cancellation e-mails nobody.** All its dates passed two weeks ago.
- **A voter who lacks a choice at an added date is not reminded.** They got an e-mail about that date.
- **A run the process died in is taken up again after 15 minutes**, unlike the other jobs' (log 0143):
  it sends nothing twice, and the voters have no later day.
- **A run can fail without throwing.** It reports how many e-mails nobody confirmed, and the page says
  until when _Spustit teď_ helps.

## What follows

- The night jobs (#1429) count the cancellation from `domain/abandonment.ts`, as the warning does.
- **The mail service has to remember a key for 3 days** (#1302). It remembers one for 6 hours (log
  0061), so an e-mail that arrived while its answer was lost would be delivered again by a run later
  that day or the next morning.
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § Background jobs.

## Turned down

- **A new notice for every attempt**: a lost answer would mean a second e-mail.
- **Reminding on the last day after a day's outage**: another wording for a case that hardly happens.
- **Asking the organiser until the meeting is cancelled**, as the design said: for two weeks it would ask
  for a choice nobody can make.
