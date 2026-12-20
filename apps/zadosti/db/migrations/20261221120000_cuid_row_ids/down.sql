-- data-table/transaction: none
--
-- Undoes `up.sql`: every table is rebuilt with counted integers again, each row numbered by its
-- `rowid`, which `up.sql` set to the row's old ID and SQLite counts on from there for a row
-- written since. Same frame as `up.sql`, for the same reason.

PRAGMA foreign_keys = OFF;

BEGIN;

-- Each table's integers again, by its CUIDs.
CREATE TEMP TABLE ids_administrators (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_administrators (new, old) SELECT id, rowid FROM administrators;
CREATE TEMP TABLE ids_requests (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_requests (new, old) SELECT id, rowid FROM requests;
CREATE TEMP TABLE ids_codes (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_codes (new, old) SELECT id, rowid FROM codes;
CREATE TEMP TABLE ids_request_events (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_request_events (new, old) SELECT id, rowid FROM request_events;
CREATE TEMP TABLE ids_limit_events (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_limit_events (new, old) SELECT id, rowid FROM limit_events;

-- administrators
CREATE TABLE administrators_old (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  added_by TEXT,
  added_at TEXT NOT NULL,
  removed_at TEXT
) STRICT;

INSERT INTO administrators_old (id, email, display_name, added_by, added_at, removed_at)
SELECT
  (SELECT old FROM ids_administrators WHERE new = t.id),
  t.email,
  t.display_name,
  t.added_by,
  t.added_at,
  t.removed_at
FROM administrators AS t
ORDER BY t.rowid;
DROP TABLE administrators;
ALTER TABLE administrators_old RENAME TO administrators;
CREATE UNIQUE INDEX administrators_listed_email ON administrators (email) WHERE removed_at IS NULL;

-- requests
CREATE TABLE requests_old (
  id INTEGER PRIMARY KEY,
  first_name TEXT NOT NULL CHECK (length(first_name) BETWEEN 1 AND 60),
  last_name TEXT NOT NULL CHECK (length(last_name) BETWEEN 1 AND 60),
  contact_email TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('member', 'editor_in_chief')),
  message TEXT CHECK (message IS NULL OR length(message) <= 1000),
  source TEXT,
  form_token_hash TEXT,
  proposed_address TEXT,
  created_at TEXT NOT NULL,
  verified_at TEXT,
  done_at TEXT,
  created_address TEXT,
  declined_at TEXT,
  decline_reason TEXT CHECK (decline_reason IS NULL OR length(decline_reason) <= 1000),
  decided_by INTEGER REFERENCES administrators (id),
  decision_mailed_at TEXT,
  form_key_hash TEXT
) STRICT;

INSERT INTO requests_old (id, first_name, last_name, contact_email, kind, message, source,
  form_token_hash, proposed_address, created_at, verified_at, done_at, created_address,
  declined_at, decline_reason, decided_by, decision_mailed_at, form_key_hash)
SELECT
  (SELECT old FROM ids_requests WHERE new = t.id),
  t.first_name,
  t.last_name,
  t.contact_email,
  t.kind,
  t.message,
  t.source,
  t.form_token_hash,
  t.proposed_address,
  t.created_at,
  t.verified_at,
  t.done_at,
  t.created_address,
  t.declined_at,
  t.decline_reason,
  (SELECT old FROM ids_administrators WHERE new = t.decided_by),
  t.decision_mailed_at,
  t.form_key_hash
FROM requests AS t
ORDER BY t.rowid;
DROP TABLE requests;
ALTER TABLE requests_old RENAME TO requests;
CREATE UNIQUE INDEX requests_one_waiting ON requests (contact_email)
  WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL;
CREATE UNIQUE INDEX requests_form_token ON requests (form_token_hash)
  WHERE form_token_hash IS NOT NULL;
CREATE INDEX requests_unverified ON requests (created_at) WHERE verified_at IS NULL;
CREATE UNIQUE INDEX requests_form_key ON requests (form_key_hash)
  WHERE form_key_hash IS NOT NULL;

-- codes
CREATE TABLE codes_old (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sent_at TEXT,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used_at TEXT,
  send_failed_at TEXT
) STRICT;

INSERT INTO codes_old (id, request_id, code_hash, created_at, sent_at, expires_at, attempts,
  used_at, send_failed_at)
SELECT
  (SELECT old FROM ids_codes WHERE new = t.id),
  (SELECT old FROM ids_requests WHERE new = t.request_id),
  t.code_hash,
  t.created_at,
  t.sent_at,
  t.expires_at,
  t.attempts,
  t.used_at,
  t.send_failed_at
FROM codes AS t
ORDER BY t.rowid;
DROP TABLE codes;
ALTER TABLE codes_old RENAME TO codes;
CREATE INDEX codes_request ON codes (request_id);

-- request_events
CREATE TABLE request_events_old (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined')),
  administrator_id INTEGER REFERENCES administrators (id),
  at TEXT NOT NULL,
  CHECK ((kind = 'mail_failed') = (mail IS NOT NULL)),
  CHECK ((kind = 'mail_failed') = (administrator_id IS NULL))
) STRICT;

INSERT INTO request_events_old (id, request_id, kind, mail, administrator_id, at)
SELECT
  (SELECT old FROM ids_request_events WHERE new = t.id),
  (SELECT old FROM ids_requests WHERE new = t.request_id),
  t.kind,
  t.mail,
  (SELECT old FROM ids_administrators WHERE new = t.administrator_id),
  t.at
FROM request_events AS t
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_old RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

-- limit_events
CREATE TABLE limit_events_old (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('form', 'code', 'public_mail')),
  key TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

INSERT INTO limit_events_old (id, kind, key, at)
SELECT
  (SELECT old FROM ids_limit_events WHERE new = t.id),
  t.kind,
  t.key,
  t.at
FROM limit_events AS t
ORDER BY t.rowid;
DROP TABLE limit_events;
ALTER TABLE limit_events_old RENAME TO limit_events;
CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);

DROP TABLE ids_administrators;
DROP TABLE ids_requests;
DROP TABLE ids_codes;
DROP TABLE ids_request_events;
DROP TABLE ids_limit_events;

COMMIT;

PRAGMA foreign_keys = ON;
