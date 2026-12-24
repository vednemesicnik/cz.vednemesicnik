# The editorial board's Google Sheet

A **private Google Sheet**, **"Vedneměsíčník — Redakce"**, keeps the telephone numbers and notes about
the people of the editorial board (redakce) that the newsroom's roster does not have. The chief editors
edit it directly, without a sign-in to the administration.

**It decides nothing.** Neither the web nor Publikace reads it, and nothing carries a change from it
anywhere:

- **Who is in the newsroom and in which role** is the roster in Publikace. `/editorial-board` shows the
  web's own authors, which follow it
  ([_author-roles-and-permissions.md](_author-roles-and-permissions.md#the-newsrooms-roster)).
- **An enrolment** goes to Žádosti ([its product document](../../zadosti/docs/product.md)).
  `/editorial-board/enrolment`, the address on the printed leaflet, redirects there for good, and
  whoever is accepted is written to the roster.
- **The yearly question** whether somebody is still in the newsroom is asked by Publikace, which writes
  the answer to the roster
  ([log 0191](../../../docs/work-log/0191-the-activity-question-is-answered-in-publikace-and-its-links-carry-a-rounds-id.md)).

The Apps Script project that used to work with the sheet is retired by hand in #1780.

The sheet recovers from its version history.

## The list `Kontakty`

A person is a row with a name.

| Header               | Notes                                                                       |
| -------------------- | --------------------------------------------------------------------------- |
| `Jméno`              | full name                                                                   |
| `Role`               | the roles as the sheet knew them, chosen from the list `Role`               |
| `E-mail`             | one cell can hold several addresses, separated by commas, semicolons or spaces |
| `Telefon`            |                                                                             |
| `Poznámka`           |                                                                             |
| `Stav`               | `V redakci`, `Mimo redakci` or `Vyřazení bez odpovědi`; it colours the row and claims no reason |
| `Poslední potvrzení` | date; empty means none on record, not that the person did not confirm       |
| `Dotaz odeslán`      | date; the sheet never sent a round of the question                          |
| `Odchod či vyřazení` | date; not filled when somebody changed `Stav` by hand                       |
| `Odeslání formuláře` | date of an application accepted in the sheet until December 2026            |

The list `Role` holds the names of the roles, their headings on the web and their order from the time
before Publikace kept them.
