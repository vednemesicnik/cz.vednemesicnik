# The editorial board's Google Sheet

A **private Google Sheet** keeps the yearly question whether people are still in the editorial board
(redakce), and the enrolments that have not been decided in it yet. The chief editors edit it directly,
without a sign-in to the administration.

**A new enrolment goes to Žádosti, not here.** `/editorial-board/enrolment`, the address on the printed
leaflet, redirects for good to `zadosti.vednemesicnik.cz/form/enrolment`, and the invitation under the
articles and on `/editorial-board` links there. Whoever is accepted there is written to the newsroom's
roster in Publikace, and never to this sheet
([Žádosti's product document](../../zadosti/docs/product.md)). Only a confirmation link the web mailed
before the redirect still adds a row to `Přihlášky`; it is valid for 72 hours. Its pages and the
script's half go with #1690.

**It does not decide what `/editorial-board` shows.** The page reads the web's own authors, which
follow the newsroom's roster in Publikace
([_author-roles-and-permissions.md](_author-roles-and-permissions.md#the-newsrooms-roster)). Nothing
carries a change from the sheet to the roster by itself, so the chief editors make it in Publikace
too: they add whom they accept on `Přihlášky`, bring back who returns, add a new role, and mark whoever leaves as
outside the newsroom. An administrator may import the sheet's lists again instead, but that only adds
people the roster does not have.

One standalone Apps Script project works with the spreadsheet,
[`SCRIPT__Editorial_Board__Membership`](https://github.com/vednemesicnik/SCRIPT__Editorial_Board__Membership),
in its own **private** repo (the link 404s without access): the setup, the edit trigger, the signed
writes from the app and the scheduled jobs. It is not bound to the sheet, because everyone who edits a
bound sheet also edits its project (log 0059). Its README has the steps, and
[Apps Script web apps](_apps-script-web-apps.md) shows where it sits among the scripts the web uses.

## 1. The spreadsheet

There is one, **"Vedneměsíčník — Redakce"**, shared as Editor with the web's app account. It
recovers from its version history, so nothing builds a new one from scratch.

## 2. The setup script

In the project, select `setupSpreadsheet` and **Run**. It is made for the populated
sheet and is idempotent: it adds missing headers, deletes nothing and leaves the values in `Role`
alone. It requires `Kontakty` and `Role` to exist. Name a version in the spreadsheet's history before
its first run.

It adds `Telefon` and the lifecycle columns to `Kontakty`, sets the row colours, creates `Přihlášky`,
and on the first run gives each named row a `Stav` from the old `Aktivní` checkbox, a column that is
then removed by hand.

### Manual settings the script can't do

The Sheets API exposes neither setting ([googleapis #2676](https://github.com/googleapis/google-api-python-client/issues/2676)),
so they are set in the UI on the `Role` column of `Kontakty` — **Data ▸ Data validation ▸** the
rule — and the script never applies that rule again, which would drop them:

- **Multi-select** — switch the dropdown **Display style** to **Chip**, then enable
  **Allow multiple selections**. The toggle stays greyed out until the dropdown is
  chip-style. A member can then hold several roles.
- **Chip colors** — pick a color per role option in the same dropdown editor.

`Stav` on `Kontakty`, and `Stav` and `Role` on `Přihlášky`, show chips too, set the same way, with a
color per `Stav` value. The script compares the `Stav` list and applies the rule again only when it differs.

## 3. Reference: sheet design

Column headers are in Czech — the editors are the audience — and both the script and Publikace's import locate columns
**by header label**, so they may be reordered (within each sheet) without breaking anything. The
labels, values and notes went through the copywriter; they live in the project's `config.gs`.

**`Role` sheet** (protected — owner-only edits):

| Column | Header             | Example                     | Notes                                  |
| ------ | ------------------ | --------------------------- | -------------------------------------- |
| A      | `Role`             | název role v jednotném čísle | value shown in the `Kontakty` dropdown |
| B      | `Označení na webu` | název role v množném čísle    | the web's heading, through the import into Publikace |
| C      | `Pořadí`           | 1                           | the web's order, through the same import |

**`Kontakty` sheet**:

| Header               | Type             | Notes                                                        |
| -------------------- | ---------------- | ------------------------------------------------------------ |
| `Jméno`              | text             | member's full name; a member is a row with a name            |
| `Role`               | dropdown (chips) | validated against the `Role` sheet, rejects unknown values   |
| `E-mail`             | text             | one cell can hold several addresses, separated by commas, semicolons or spaces, and the row is found by any of them |
| `Telefon`            | text             | added beside `E-mail`, filled from an accepted application   |
| `Poznámka`           | text             |                                                              |
| `Stav`               | dropdown         | `V redakci`, `Mimo redakci` or `Vyřazení bez odpovědi`; the yearly question goes to `V redakci` alone |
| `Poslední potvrzení` | date             | empty means none on record, not that the person did not confirm |
| `Dotaz odeslán`      | date             | start of the current round of the question, from #392        |
| `Odchod či vyřazení` | date             | not filled when somebody changes `Stav` by hand              |
| `Odeslání formuláře` | date             | copied from the application on acceptance                    |

`Mimo redakci` means the person is not part of the editorial board right now: they left, stopped
contributing or are on a pause. `Stav` claims no reason.

**`Přihlášky` sheet**: applications until the chief editors decide, apart from the directory of
people who are in the editorial board. A row arrives when someone presses the button on the
confirmation page, and accepting moves the person to `Kontakty`.

| Column | Header               | Type     | Notes                                                        |
| ------ | -------------------- | -------- | ------------------------------------------------------------ |
| A      | `Jméno`              | text     |                                                              |
| B      | `E-mail`             | text     |                                                              |
| C      | `Telefon`            | text     |                                                              |
| D      | `Zájem o činnost`    | text     | optional answer from the form; copied to an empty `Poznámka` on acceptance |
| E      | `Odeslání formuláře` | date     |                                                              |
| F      | `Ověření e-mailu`    | date     | verifies the address only; the row is deleted 12 months later |
| G      | `Stav`               | dropdown | `Čeká na přijetí`, `Přijato`, `Nepřijato`; says what was decided, not where the person is today |
| H      | `Role`               | dropdown | from the `Role` sheet, chosen before `Přijato`               |
| I      | `Zápis do Kontaktů`  | date     | filled in by the script once the person is on `Kontakty`     |

Behaviour:

- Conditional formatting reads `Stav` and colours each named row of `Kontakty`, pastel green for
  `V redakci` and pastel red otherwise. (Any such rule combines
  its conditions with `*` rather than `AND(…,…)` and has no `TRUE`/`FALSE`: `whenFormulaSatisfied`
  doesn't localise the separator, so a comma breaks the rule in a Czech-locale sheet.)
- `Přijato` on `Přihlášky`, with a `Role` chosen first, writes the person to `Kontakty` through the same
  trigger: a new row at the first empty name, or their existing row, found by any address in its `E-mail`
  cell. Either way they end up `V redakci`, with the role added, today's `Poslední potvrzení` and empty
  `Odchod či vyřazení` and `Dotaz odeslán`. `Zápis do Kontaktů` then keeps a retry or a fill-down from adding
  anyone twice, and nobody gets an e-mail. No role, another name on the address or a failure refuses the
  row: `Stav` goes back and a note on the cell says why. A fill-down has no old values, so its refused rows
  go to `Čeká na přijetí` ([log 0068](../../../docs/work-log/0068-acceptance-refuses-a-different-name-and-a-refused-fill-down-goes-to-pending.md)).
  `Nepřijato` moves nothing.
- `handleSpreadsheetEdit`, an installable trigger, acts when one `Stav` cell
  changes on a named row of `Kontakty`: it clears `Dotaz odeslán`, and for `V redakci` writes today's
  `Poslední potvrzení` and clears `Odchod či vyřazení`. A paste across rows writes no date. It moves no
  row: `Kontakty` is sorted by name only, by a nightly job and never on an edit.
- `runScheduledJobs`, a daily trigger between 4 and 5 a.m., deletes `Přihlášky` rows 12
  months after `Ověření e-mailu` whatever their `Stav`, sorts `Kontakty` by `Jméno` with reserve rows last and,
  on Mondays while someone is `Čeká na přijetí`, tells the chief editors' group how many wait and how long the
  longest has waited. The message names nobody, and when nobody waits nothing goes out
  ([log 0070](../../../docs/work-log/0070-scheduled-jobs-stamp-each-job-when-it-finishes-and-resume-on-the-next-night.md)).
- The same trigger asks whether people are still in the editorial board (#392). In September everyone
  `V redakci` whose `Poslední potvrzení` is empty or at least three months old gets an e-mail with *Jsem pořád
  v redakci* and *Odcházím z redakce*, and today's `Dotaz odeslán`. Reminders follow 4 and 8 weeks later, the
  final warning at 11, and at 12 weeks a notice with a 30-day link back, then `Vyřazení bez odpovědi`, today's
  `Odchod či vyřazení` and an empty `Dotaz odeslán`. Only rows still `V redakci` are mailed or removed; a date
  typed into `Poslední potvrzení` on or after the round's day ends the round, and people sharing an address
  under different names are never asked. The buttons lead to `/editorial-board/activity/confirm`, where opening
  the link writes nothing and the press posts `confirmActive`, `leave` or `reactivate`
  ([log 0072](../../../docs/work-log/0072-re-confirmation-links-are-signed-by-the-script-and-the-ladder-keeps-its-rungs-in-script-properties.md)).
