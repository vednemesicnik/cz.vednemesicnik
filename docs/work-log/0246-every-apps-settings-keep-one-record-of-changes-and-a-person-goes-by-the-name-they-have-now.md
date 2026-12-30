# 0246. Every app's Settings keep one record of changes, and a person goes by the name they have now

- Date: 2026-12-30
- Issues: #1993, #2027

## Context

Žádosti kept each change of a kind's group in `group_changes` and listed them in Settings. Fakturace
needed the same for the whole of its Settings, where nobody could tell who changed the bank account,
and no other app had a record at all. Fakturace also stored people in its history by their name of
that day, while Žádosti and Úkoly store their row of `people`.

## Outcome

- **One table, `settings_changes`, in every app that keeps the record**: the field, the old and the
  new value, the person and the time, one row for each field. The app's migration creates it, the
  server kit writes it inside the transaction of the change and reads it. The app brings its fields,
  their names and its sections. It is kept for good.
- **One page, `/settings/changes`**, the administrator's. Settings ends with a section that says the
  latest change and leads there, as it does for the background jobs.
- **A person is stored as their row and called by the name Google gives now**, by
  `readPersonNames()`. The address stands beside the name only where two people of the app share it,
  and alone for somebody without a name.

## What follows

- After somebody is renamed, the older history shows the new name.
- A person the record names stays in `people`, so each app's sweep counts `settings_changes` in.
- Žádosti's `group_changes` is copied and no longer read. A release later it goes (#2029).
- The other apps take the record over in issues of their own. Portál, Schůzky and Publikace first
  need a row with an ID for each person.
- What there is: `packages/server-kit/docs/modules.md` § Lists and Settings and
  `packages/ui/docs/components.md` § A Settings page.

## Turned down

- **A second record in Fakturace, of a shape that suits it.** Two records and two pages for one
  question, and the next app would have to choose.
- **The name of that day beside the person.** It would tell a renamed person apart from nobody the row
  does not already tell apart, and an erased person would have to be erased in every row.
- **The changes listed on the Settings page itself**, as Žádosti had them. That holds for one kind of
  field and a few rows; the first filling-in of Fakturace alone writes twenty.
