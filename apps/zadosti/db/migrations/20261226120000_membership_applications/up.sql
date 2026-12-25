-- data-table/transaction: none
--
-- Applications for membership in the association (#1801): what one holds beside `requests`, its
-- signed declaration, and the e-mail that tells the applicant it arrived.

PRAGMA foreign_keys = OFF;

BEGIN;

-- The history of a request, one row an event. `person_id` is who did it, and no one for an e-mail
-- that did not go: `received` is the one that tells an applicant for membership that the
-- application arrived. `unconfirmed` is an acceptance of an enrolment Publikace did not confirm, and
-- `previous_name` the name a correction replaced, kept for an enrolment alone.
CREATE TABLE request_events_new (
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

-- What an application for membership holds beside `requests`, one row for each, deleted with its
-- request. `birth_date` is `1990-05-14`, `phone` as it was typed, `application_code` what the
-- applicant names the application by.
--
-- `address_verified_at` is when the right code proved the contact address. Until the signed
-- declaration comes, `verified_at` of the request stays empty: the application is the applicant's
-- own draft, which the association does not see.
CREATE TABLE membership_details (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests (id) ON DELETE CASCADE,
  birth_date TEXT NOT NULL,
  address TEXT NOT NULL CHECK (length(address) BETWEEN 1 AND 300),
  phone TEXT CHECK (length(phone) BETWEEN 9 AND 40),
  application_code TEXT NOT NULL UNIQUE,
  address_verified_at TEXT
) STRICT;

-- The signed declaration of an application that was sent, one row for each. The file itself is
-- beside the database, named by the row's `id`; its original name is kept nowhere.
CREATE TABLE membership_scans (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests (id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('application/pdf', 'image/jpeg', 'image/png')),
  size INTEGER NOT NULL CHECK (size > 0)
) STRICT;

-- The application's code, which the last page shows again to a browser whose answer was lost.
ALTER TABLE request_outcomes ADD COLUMN application_code TEXT;

COMMIT;

PRAGMA foreign_keys = ON;
