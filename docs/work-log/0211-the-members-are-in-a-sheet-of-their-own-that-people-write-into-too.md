# 0211. The members are in a sheet of their own, that people write into too

- Date: 2026-12-25
- Issues: #1818

## Context

Log 0210 settled that Žádosti keeps requests only, and took the members' sheet for the one the old script wrote,
_Přihlášky do spolku_. That is a sheet of applications: half its columns served the script, which also works on its
rows. What the association wants is a list of its members, kept by the app and by people alike.

## Outcome

- **An admission is written into a new sheet, _Členové spolku_**, on the same shared drive. The old sheet is not
  written to by Žádosti and is deleted with its script (#1809).
- **It holds what is true of a member**, and nothing of the application: no day of sending, code, consent or age.
  The code is in the name of the declaration's file, which the row links.
- **People write there as well**: members from before the app, corrections, and `Členství ukončeno`, which the app
  leaves empty and does not ask for. The app adds rows and changes only its own.
- **The last row is the last one with anything in it.** A person may leave any cell empty, so no column can tell, and the
  app reads the whole tab. It uses only which rows are empty and
  the names of the columns.
- **Everybody with an account on the domain may see the members' first names and surnames**, in a sheet of their own that
  a formula fills. The app does not write it, and the application's form says so.

The order of the steps, the numbers given beforehand and the finishing by a person hold as log 0209 says.

## What follows

- The members' data pass through the app at each admission, which log 0209 avoided. They are not stored, logged or shown
  ([security.md](../../apps/zadosti/docs/security.md#the-apps-google-account)).
- A checkbox or a formula filled in ahead counts as a filled row, and the app then writes below it.
- `ZADOSTI_MEMBERSHIP_SPREADSHEET_ID` is the new sheet's ID, and #1803 tries the writes of log 0209 on it.

## Turned down

- **A column people have to fill**, by which the last row is found: the first row without it would be followed by the app's in
  the wrong place, and nobody would be told.
- **The new row always right under the header**: nothing would have to be read, but the sheet would run from the newest
  among rows people add at the end.
- **`values.append`**: it carries no mark, as log 0209 says.
