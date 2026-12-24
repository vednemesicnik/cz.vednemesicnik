# 0198. Publikace sends the final versions itself, and no Apps Script job calls it any more

- Date: 2026-12-23
- Issues: #1599, epic #1595

## Context

`SCRIPT__Publication__Article_Approvals` was the last job in Apps Script that talked to the app: it took the clauses
that waited, mailed each author the final version, asked `SCRIPT__Mail__Reply_Check` about the replies and filed
the consents. #1752 had brought the reading and the filing into the app; what was left was sending an e-mail that
asks for a licence, and must not go twice.

## Outcome

- **The app sends under the script's own keys.** The Mailer gets `article-approvals:` and the SHA-256 of the clause's
  `sendKey`, as the script's Toolkit made it, not the bare `sendKey`. So an e-mail the script sent before the switch
  is not sent again by the app. A test holds one known value.
- **The e-mail is the script's, word for word.** A test compares all three openings and the clause with what the
  script's template gives.
- **The PDF passes through the app and is checked before it goes.** The clause names it by its SHA-256, so a file that is
  gone, another or over 10 MB is _Chyba_ on its clauses rather than an attachment. Drive that does not answer marks
  nothing.
- **An e-mail the Mailer did not confirm is tried once more, in a later run**, ten minutes on at the earliest, under the
  same key. Only then is it _Chyba_. Not in the same run: the Mailer remembers a key only once the e-mail went, and a
  try that timed out may still be sending.
- **Sending goes first and never holds up the reading.** Each half has its own time, and either one fails the run.
- **It runs at :20 and :50**, as log 0197 left them.
- **With the last job goes everything a script needed**: the two paths, the check of a Google ID token with its two
  variables, the start of a job through `doPost` (log 0095), and in the server kit the times Apps Script chose, with
  _kolem_ and the interval a job reported. Every job of every app now has an exact schedule. `/api/v1` serves only
  the other apps.

## What follows

- **Right before the release that carries this**, `/settings/jobs` must not show _Žádosti a odpovědi u článků_ as
  _Běží_, nor its last run without an end. An e-mail would not go twice, but a PDF the script filed without
  reporting it would stay beside a second one.
- The script, its trigger, its deployment and its variables retire by hand once the release is proven (#1755), with
  `article_clauses.claim_key`, `claimed_at` and the ten minutes' wait for a clause the script took.
- **A rollback to the previous image works while they are there**: the script finds its paths again, and the keys are
  the same.
- The current state is in [architecture.md](../../apps/publikace/docs/architecture.md) § Background work.

## Turned down

- **A release gate.** The script loses its paths with the same deploy, so behind a gate nobody would write to the
  authors.
- **Writing each e-mail down as it goes.** One write at the end is enough, because a repeated run is stopped by the
  Mailer's keys, and it keeps the job out of the other writes' way.
- **Attaching the PDF by its link on Drive.** The author consents to the file they were sent, and it has to stay in
  the conversation that is the proof.
