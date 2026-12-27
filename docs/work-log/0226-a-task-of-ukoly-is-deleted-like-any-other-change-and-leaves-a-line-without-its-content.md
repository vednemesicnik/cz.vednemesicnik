# 0226. A task of Úkoly is deleted like any other change, and leaves a line without its content

- Date: 2026-12-27
- Issues: #1905, part of #1851

## Context

A task leaves its board by being cancelled, or 30 days after it was finished, and nothing showed it after
that. A task added by mistake, or one that carried a stranger's data, could not be deleted at all. The
drawing of the archive was a table, which fell apart on a phone.

## Outcome

- **The archive is a list of records**, as the archive of Schůzky is, with 20 on a page (`17a`, `17c`). It
  starts exactly where _Hotovo_ ends, by the same `doneShownSince()`.
- **A row shows how a result or a reason begins**, at most 100 characters, cut on the server. The whole of
  it is on the task's page, to which the row leads.
- **A deleted task leaves a line**: its number, who deleted it, when and why. The reason is required. The
  archive will show the line (#1906) with the whole reason, since nothing else is left of the task.
- **A deletion carries the version the administrator saw**, as every move but taking on and letting go
  does (log 0221). When somebody changed the task meanwhile, it stays, and the reason comes back to be
  copied.
- **A step on a task somebody deleted meanwhile leads back to its list**, which says so, instead of a 404.
- **The archive's search is left out of the request log**, as the search of Publikace's roster is.

## What follows

- `deleted_tasks` names its board without a cascade, as `tasks` does, so whatever deletes a board deletes
  its lines first (#1852).
- The reason of a deletion does not count its characters, as a task's title, description, result and
  reason of a cancellation do: `CountedTextarea` (log 0221) cannot be a required field yet, and learns it
  in #1906.
- Nobody can find a deleted task by its title or its number. The line in the archive will be all there is.

## Turned down

- **Deleting whatever the task holds by then**: the administrator read an older text, and what somebody
  has added since would go without anybody seeing it.
- **Keeping the title in the line**: the title may be what must not be there.
- **Searching in the database**: SQLite folds no diacritics, and one board has hundreds of rows at most.
