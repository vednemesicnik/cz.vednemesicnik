-- data-table/transaction: none
--
-- Admissions to the association under way (#1808).
--
-- `refused` joins the history: an admission to the association Google did not write, with who
-- recorded it. `unconfirmed` is one it did not answer as well as an enrolment Publikace did not
-- confirm, and `done` one that stands in the members' sheet.

PRAGMA foreign_keys = OFF;

BEGIN;

-- request_events
CREATE TABLE request_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (
    kind IN ('corrected', 'done', 'declined', 'mail_failed', 'refused', 'unconfirmed')
  ),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined', 'ended', 'received')),
  person_id TEXT REFERENCES people (id),
  at TEXT NOT NULL,
  previous_name TEXT,
  CHECK ((kind = 'mail_failed') = (mail IS NOT NULL)),
  CHECK ((kind = 'mail_failed') = (person_id IS NULL)),
  CHECK (previous_name IS NULL OR kind = 'corrected')
) STRICT;

INSERT INTO request_events_new (rowid, id, request_id, kind, mail, person_id, at, previous_name)
SELECT
  t.rowid,
  t.id,
  t.request_id,
  t.kind,
  t.mail,
  t.person_id,
  t.at,
  t.previous_name
FROM request_events AS t
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_new RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

-- An admission to the association somebody began to record, one row for each application, deleted
-- with it. It is written before Google is first asked to write, so whatever cuts the recording
-- short leaves an application that says its admission has to be finished, and gone again when
-- nothing was written.
--
-- `person_id`, `decided_on` (`2026-12-12`, the assembly's) and `started_at` are the first
-- attempt's and never change. `drive_file_id` and `row_mark` are the numbers the declaration and
-- the row in the members' sheet are given, so that a repeat makes neither twice; the two stamps
-- after them say which of them Google confirmed.
--
-- `attempted_at` is the last attempt, and `is_unanswered` whether Google left it without an answer,
-- true until it is known otherwise.
CREATE TABLE membership_admissions (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests (id) ON DELETE CASCADE,
  person_id TEXT NOT NULL REFERENCES people (id),
  decided_on TEXT NOT NULL,
  started_at TEXT NOT NULL,
  drive_file_id TEXT NOT NULL,
  row_mark INTEGER NOT NULL CHECK (row_mark > 0),
  file_stored_at TEXT,
  row_written_at TEXT,
  attempted_at TEXT NOT NULL,
  is_unanswered INTEGER NOT NULL CHECK (is_unanswered IN (0, 1)),
  CHECK (row_written_at IS NULL OR file_stored_at IS NOT NULL)
) STRICT;

COMMIT;

PRAGMA foreign_keys = ON;
