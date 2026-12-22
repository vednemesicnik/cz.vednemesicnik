# 0188. Enrolments leave the web and the sheet for Žádosti

- Date: 2026-12-22
- Issues: #1592, #1689, #1690

## Context

An enrolment to the newsroom was a form on the web, confirmed by a link from an e-mail and written to
the sheet's `Přihlášky` tab, where the chief editors accepted it (0060, 0065, 0066, 0068). Since the
web shows the newsroom from the roster in Publikace (0181, 0183, #1654), an acceptance in the sheet
alone put nobody on _Redakce_.

## Outcome

- **Žádosti takes an enrolment and decides it**, and writes an accepted person to the roster (0187).
- **The web only leads there.** `/editorial-board/enrolment` redirects for good, because a printed
  leaflet carries its QR code. The confirmation pages, their tokens and the nightly deletion are gone,
  and a migration deletes what was still unconfirmed.
- **The script keeps the yearly question alone.** The writes, the acceptance and the Monday reminder of
  `Přihlášky` are gone from `SCRIPT__Editorial_Board__Membership`; the tab is deleted by hand.

## What follows

- The web releases before the script, whose `enrol` the released web still calls.
- `Verification.payload` is unused and stays for the rollback to the previous image; #1701 drops it.
- Whoever is accepted in Žádosti is not on `Kontakty`, so the yearly question misses them until it moves
  off the sheet (#1591).

## Turned down

- **Carrying the sheet's waiting enrolments over to Žádosti.** An app would have had to read a tab of
  personal data for a handful of rows, and in the end none waited.
