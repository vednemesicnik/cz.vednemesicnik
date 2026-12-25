-- data-table/transaction: none
--
-- Undoes `up.sql`.

PRAGMA foreign_keys = OFF;

BEGIN;

-- request_events
-- The older history has no word for an admission Google did not write: those rows go.
CREATE TABLE request_events_old (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed', 'unconfirmed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined', 'ended', 'received')),
  person_id TEXT REFERENCES people (id),
  at TEXT NOT NULL,
  previous_name TEXT,
  CHECK ((kind = 'mail_failed') = (mail IS NOT NULL)),
  CHECK ((kind = 'mail_failed') = (person_id IS NULL)),
  CHECK (previous_name IS NULL OR kind = 'corrected')
) STRICT;

INSERT INTO request_events_old (rowid, id, request_id, kind, mail, person_id, at, previous_name)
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
WHERE t.kind <> 'refused'
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_old RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

-- An application under way waits again as if nothing had been written: before anybody records it a
-- second time, its code has to be looked up in the members' sheet.
DROP TABLE membership_admissions;

COMMIT;

PRAGMA foreign_keys = ON;
