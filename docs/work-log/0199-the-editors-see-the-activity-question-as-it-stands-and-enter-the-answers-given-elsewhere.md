# 0199. The editors see the activity question as it stands, and enter the answers given elsewhere

- Date: 2026-12-23
- Issues: #1734, #1591

## Context

Logs 0191 and 0193 built the answer and the job that asks, reminds and drops, both hidden in production. Turning
them on without a page would drop people nobody sees coming. None of the e-mails takes a plain reply for an
answer, so somebody who writes back to the newsroom or says it in person is dropped unless an editor enters it.
A note from #1733 held that an address the mail service refuses could not be told from the data. It can: each e-mail is
written before it is sent, so one that did not leave stays without a confirmation.

## Outcome

- **Everything the page shows is worked out when it is opened**, from the roster, the rounds and the notices, as
  the ladder itself is. Whoever has contributed, left or returned since looks so at once, though the job ends
  the round only the next morning. Nothing new is stored and there is no migration.
- **An editor's answer is the person's own.** It ends the round as _Chci pokračovat_ does and spares the next one. The
  request names the round, not the person, so a page left open does not end another one.
- **It can be taken back at once**, by the toast, only as the very answer given and while nothing else has changed. A person
  marked by mistake would otherwise not be asked for a year and nobody would know.
- **A warning stands over the roster while a final warning runs**, since the page alone is opened only by somebody who
  remembers it.
- **The question runs in production from the release that carries this**, and asks nobody before 1 September 2027, which
  `FIRST_ROUND` holds. Publikace does not start without `ACTIVITY_LINK_SECRET`.

## What follows

- The page cannot say why an e-mail did not leave: a wrong address and an outage look alike, and the words hold for
  both. An e-mail returned later as undeliverable counts as sent.
- When a final warning runs over the first day of the next round, the page names the day in the warning, but the job
  starts the round again (log 0193) and asks anew. It takes an outage or a changed address, and nobody is dropped early.
- The sheet's script and the web's page can go once this is released and the script's trigger is off (#1735).
- [apps/publikace/docs/product.md](../../apps/publikace/docs/product.md) and
  [apps/publikace/docs/architecture.md](../../apps/publikace/docs/architecture.md) describe the current state.

## Turned down

- **Who entered the answer.** One more personal detail to keep, for a question nobody asks.
- **A history of rounds.** Old rounds are deleted after a year anyway, and a decision needs only the one that runs.
- **A count in the panel.** The panel counts what surely waits for the reader; most of the people here answer by themselves.
- **An e-mail to the editors before each drop.** More post for everybody; it can be added if the warning over the roster turns
  out not to be enough.
- **A reason stored with an e-mail that failed.** It would tell a wrong address from an outage only sometimes.
