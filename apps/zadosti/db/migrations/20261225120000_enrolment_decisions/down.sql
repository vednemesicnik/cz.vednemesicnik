-- data-table/transaction: none
--
-- Undoes `up.sql`.

PRAGMA foreign_keys = OFF;

BEGIN;

-- The older history has no word for an acceptance Publikace did not confirm: its rows go.
CREATE TABLE request_events_old (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined', 'ended')),
  person_id TEXT REFERENCES people (id),
  at TEXT NOT NULL,
  CHECK ((kind = 'mail_failed') = (mail IS NOT NULL)),
  CHECK ((kind = 'mail_failed') = (person_id IS NULL))
) STRICT;

INSERT INTO request_events_old (rowid, id, request_id, kind, mail, person_id, at)
SELECT
  t.rowid,
  t.id,
  t.request_id,
  t.kind,
  t.mail,
  t.person_id,
  t.at
FROM request_events AS t
WHERE t.kind <> 'unconfirmed'
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_old RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

CREATE TABLE enrolment_details_old (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests (id) ON DELETE CASCADE,
  phone TEXT NOT NULL CHECK (length(phone) BETWEEN 9 AND 40)
) STRICT;

INSERT INTO enrolment_details_old (rowid, id, request_id, phone)
SELECT
  t.rowid,
  t.id,
  t.request_id,
  t.phone
FROM enrolment_details AS t
ORDER BY t.rowid;
DROP TABLE enrolment_details;
ALTER TABLE enrolment_details_old RENAME TO enrolment_details;

DROP TABLE enrolment_roles;

COMMIT;

PRAGMA foreign_keys = ON;
