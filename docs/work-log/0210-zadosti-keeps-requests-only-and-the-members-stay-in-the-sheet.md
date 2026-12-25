# 0210. Žádosti keeps requests only, and the members of the association stay in the sheet

- Date: 2026-12-25
- Later: 0211
- Issues: #1813, #1815, #1816

## Context

An admission to the association ends in a row of the members' sheet (log 0209), while an accepted enrolment to
the newsroom ends on the roster in Publikace's database. #1813 took that for the same thing solved in two ways and
planned the members' table and their screens in Žádosti, on the roster's model. The comparison left out where the
roster is: in Publikace, not in Žádosti.

## Outcome

- **Žádosti's database holds requests, and nothing a request led to.** An enrolment is handed over to the roster, an
  admission to the members' sheet. The app keeps no record of members: an admitted application is deleted at once,
  and an accepted enrolment stays only as a decided request, for its 6 months.
- **The members' sheet stays the register**, written as log 0209 says. The association also adds to it by hand the
  members from before the app, corrects them there and writes down who left.

## What follows

- The code of #1808 stays as it is. #1803 waits on nothing more, and tries the three writes of log 0209 on the real sheet.
- The sheet is not deleted with the old script (#1809).
- The app does not know a former member who applies again: they get a new row.
- Who sees the members is decided by the sharing of the sheet, not by the app.
- An app that kept the association's members, as Publikace keeps the newsroom's, would be a reason to revisit this.

## Turned down

- **A members' table with a list and a detail in Žádosti** (#1815, #1816): it would make the app for requests a
  register as well. It was planned, and its first part begun, but nothing of it was merged.
