# 0145. Schůzky renders its e-mails and hands them straight to the mail service

- Date: 2026-12-14
- Issues: #1302, #1360, #1428

## Context

The design of 5 Dec 2026 put a new Apps Script between Schůzky and `SCRIPT__Mail__Send`: the app would
send data, the script would render the e-mail and check the limits a second time. Since then Účty has
rendered its own e-mails and handed them to its mailbox's mail service through
`packages/server-kit/mail/`.

## Outcome

- **There is no meeting notice script.** Schůzky renders its e-mails as Účty does and calls the mail
  service of `schuzky@` itself. #1302 builds it.
- **The app's limits are the only ones.** They are counted in the transaction that writes the notice
  (log 0126).
- **The jobs stay in the app too.** Its machine runs all the time and the runner exists (log 0143), so an
  Apps Script trigger would add a project, a secret and a guarded address and save nothing.

## What follows

- Whoever holds the app's mail key can send anything from `schuzky@`. The same holds for Účty; the
  mailbox is Schůzky's own, so a misuse spends only its reputation and quota.
- The variables are `GAS_MAIL_SEND_URL` and `GAS_MAIL_SEND_SECRET`, the server kit's names.
- The current state is in [architecture.md](../../apps/schuzky/docs/architecture.md) § E-mail and
  [security.md](../../apps/schuzky/docs/security.md) § The app as a mailer.

## Turned down

- **A script that renders**: one more project to deploy and version, with templates away from the code
  that fills them. Its second check of the limits would trust the numbers of the same app.
