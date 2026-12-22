-- data-table/transaction: none
--
-- What deciding an enrolment writes (#1688). Publikace writes the roster first, so an acceptance
-- it did not confirm is kept until somebody finishes it, and what the roster did is kept beside
-- the decision: the outcome, the name the person has there and the roles chosen.

PRAGMA foreign_keys = OFF;

BEGIN;

-- The history of a request, one row an event. `person_id` is who did it, and no one for an e-mail
-- that did not go. `unconfirmed` is an acceptance of an enrolment Publikace did not confirm, and
-- `previous_name` the name a correction replaced, kept for an enrolment alone.
CREATE TABLE request_events_new (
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

INSERT INTO request_events_new (rowid, id, request_id, kind, mail, person_id, at)
SELECT
  t.rowid,
  t.id,
  t.request_id,
  t.kind,
  t.mail,
  t.person_id,
  t.at
FROM request_events AS t
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_new RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

-- What an enrolment to the newsroom holds beside `requests`, one row for each (#1687): the phone
-- the editors-in-chief reach the applicant on, with the spaces as they were typed. What the
-- applicant would like to do is the request's `message`. Deleted with its request.
--
-- `attempted_at` is when the last acceptance was sent to Publikace that may have been written; on
-- a waiting request it means that nobody knows whether the person is on the roster. `outcome` and
-- `roster_name` are what the roster answered to the acceptance that holds.
CREATE TABLE enrolment_details_new (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests (id) ON DELETE CASCADE,
  phone TEXT NOT NULL CHECK (length(phone) BETWEEN 9 AND 40),
  attempted_at TEXT,
  outcome TEXT CHECK (outcome IN ('new', 'returned', 'member')),
  roster_name TEXT,
  CHECK ((outcome IS NULL) = (roster_name IS NULL))
) STRICT;

INSERT INTO enrolment_details_new (rowid, id, request_id, phone)
SELECT
  t.rowid,
  t.id,
  t.request_id,
  t.phone
FROM enrolment_details AS t
ORDER BY t.rowid;
DROP TABLE enrolment_details;
ALTER TABLE enrolment_details_new RENAME TO enrolment_details;

-- The roles chosen when an enrolment was accepted, by the names they had then, in the order the
-- roster lists them. An acceptance without a new role has none.
CREATE TABLE enrolment_roles (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  name TEXT NOT NULL
) STRICT;

CREATE INDEX enrolment_roles_request ON enrolment_roles (request_id);

COMMIT;

PRAGMA foreign_keys = ON;
