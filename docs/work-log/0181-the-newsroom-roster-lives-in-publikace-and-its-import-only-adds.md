# 0181. The newsroom roster lives in Publikace, and its import only adds

- Date: 2026-12-21
- Later: 0189, 0194
- Issues: #1652, #1589, #1588

## Context

Who works with the newsroom stood in a sheet that the web reads through Apps Script. The web, the
yearly question and the enrolments are to work from one list (#1588), which needs an identity of a
person that a name or an address is not: people share names, change addresses and come back.

## Outcome

- **A person is the ID of their row in Publikace** (`roster_people.id`), given at the import or by
  the form, and everything outside keeps that ID.
- **Leaving is a state, not a removal.** `is_in_newsroom` is a column and not derived from a
  timestamp, because the sheet knows that somebody left and not when. `left_on` is only what the app
  itself saw.
- **A person has any number of roles and addresses**, as the sheet does. Two people may share an
  address.
- **An administrator uploads the sheet's two lists as CSV.** Everything is written in one
  transaction. The import adds and never changes a person it finds, so the roster is the truth from
  the first import on, and running it again is safe.
- **A row that matches somebody by the name or the address alone is left out and named**, a namesake
  without an address among them. It may be the same person renamed, and the editors-in-chief can
  tell.
- **Erasure on request is the first deletion for good in Publikace.** Only an administrator does it,
  and `roster_removals` keeps the bare ID, so that whoever reads the roster can tell an erasure from
  a row lost by accident. The database overwrites deleted rows since, as Žádosti's does (0180).

## What follows

- **A repeated import carries no change of a person already there**: not a return, not a role added
  in the sheet, not a leaving. Until the enrolments (#1592) and the yearly question (#1591) write
  into the roster, the editors-in-chief make those changes by hand.
- **Until the web's page reads the database (#1654), a change belongs in both**, the roster and the
  sheet, which the page still reads.
- The telephone numbers, the notes and the last confirmation stay in the sheet alone.
- The roles are edited nowhere in the app: the sheet's list `Role` stays their source until somebody
  needs them after the sheet is gone.
- What the web takes over and how it pairs its present authors is #1653, and the page that shows
  them #1654. Until the page reads the database, a change on the roster shows nowhere on the web.
- The purposes, the erasure's steps and what the backups hold are in
  [security.md](../../apps/publikace/docs/security.md#personal-data).

## Turned down

- **Reading the sheet through its API.** The app's account would need access to a file with telephone
  numbers and notes that the roster does not want, for an import that ends with the sheet.
- **An import that updates.** It would write over what the editors-in-chief corrected in the app.
- **Skipping a doubtful row in silence, or adding it.** The first loses a person, the second makes
  two of one.
