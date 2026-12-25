# 0209. An admission is written to Google first, and the register is never read back

- Date: 2026-12-25
- Later: 0211
- Issues: #1594, #1806, #1807, #1808

## Context

The register of members the association must keep is a sheet with the signed declarations on a shared drive. A
script wrote it, admitted by a tick in the sheet, and mailed the applicant. Žádosti now takes the
applications (log 0208) and has to end them there: three writes to services that can each refuse, or do the
work and lose the answer, and then a deletion that cannot be undone.

## Outcome

- **The declaration, the row, the e-mail, the deletion, in this order.** Nobody is welcomed before they are in the
  register, and nothing is deleted before it is there.
- **Every write has its number before it is sent**: the file an ID Drive gave out, the row a mark of the app's as
  developer metadata, the e-mail an idempotency key. The attempt is stored with them first, so whatever is cut short
  can be repeated without a second file, row or e-mail. The e-mail's key holds for the three days the Mailer
  remembers it.
- **A person finishes what was cut short**, not a job. The first day entered holds, and until it is finished the
  application is neither closed nor aged out.
- **Of the sheet the app reads** the names of the columns, the days in `Datum podání`, to find the last row, and its
  own marks. Never a member. A correction is a person's, in the sheet.
- **The applications that waited in the sheet are finished by the script**, which takes nothing new after #1803.
  Žádosti fills `Potvrzení odesláno` in its own rows, so the script never mails one of its members.
- **The account has all of Drive as its scope and one shared drive as its reach.** No narrower scope writes into a
  folder the app did not create.

## What follows

- The columns are found by name. Renaming one refuses every admission before anything is written; moving one or adding
  one does no harm.
- The script is switched off once no row waits for it (#1809).
- Three things rest on Google's documentation until the real account is connected: that a shared drive takes an ID given
  out beforehand, that the sheet refuses a mark that is taken, and that a new link written into a row leaves its other
  cells alone, in that member's row even after somebody sorted the sheet. A finish looks for the mark first, so the second
  matters only to a row that lands after the look: the row has a time limit of its own to make that rare, and #1803
  tries all three on the real sheet before the kind opens.
- **A finish trusts Drive, not its own note, that the declaration is there**: the copy here is the last one, and
  somebody may have binned the other.
- `app/google/` stays in the app beside Publikace's Drive code. The two share the HTTP call and the letters of a
  column; Publikace writes whole lists into its own spreadsheets, and this app adds one row to a sheet of people's.

## Turned down

- **The e-mail or the deletion first**: a person would be welcomed, or their application lost, with nothing in the register.
- **Finding a row by the application's code**: it needs the app to read the register, and a person may change a cell.
- **`values.append`**: it finds the end of the table by itself, but it cannot carry a mark, so a lost answer could not be told
  from a lost write.
- **A job that finishes admissions by itself**: nobody would be there to read that a column is missing.
- **Moving the waiting rows into Žádosti**: the applicants were promised the script's way, and their scans are on the drive already.
