-- data-table/transaction: none
--
-- Undoes `up.sql`.

PRAGMA foreign_keys = OFF;

BEGIN;

-- The older code knows no application for membership, so none stays, with everything it holds.
DELETE FROM codes WHERE request_id IN (SELECT id FROM requests WHERE kind = 'membership');
DELETE FROM request_events WHERE request_id IN (SELECT id FROM requests WHERE kind = 'membership');
DELETE FROM requests WHERE kind = 'membership';
DELETE FROM request_outcomes WHERE application_code IS NOT NULL;

-- The older history has no word for the e-mail that tells an applicant the application arrived: its
-- failures go.
CREATE TABLE request_events_old (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed', 'unconfirmed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined', 'ended')),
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
WHERE t.mail IS NOT 'received'
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_old RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

ALTER TABLE request_outcomes DROP COLUMN application_code;

DROP TABLE membership_scans;
DROP TABLE membership_details;

COMMIT;

PRAGMA foreign_keys = ON;
