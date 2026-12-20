-- data-table/transaction: none
--
-- Every row is keyed by a CUID instead of a counted integer (#1538): `id TEXT PRIMARY KEY NOT
-- NULL`, and every column that refers to a row is `TEXT` too. The app makes a new row's ID with
-- `newRowId()` and passes it in the `INSERT`. SQLite cannot make a CUID, so the rows already here
-- get an ID of the same shape from SQL: `c` and 23 random hex digits, 24 characters, which
-- `isRowId()` accepts. `sessions` and `request_outcomes` were already keyed by text.
--
-- Every table that has an ID or refers to one is rebuilt, as
-- `packages/server-kit/docs/migrations.md` § Rebuilding a table says, with its old IDs translated
-- through a map per table. Each row is copied with its old ID as its `rowid`, so `ORDER BY rowid`
-- keeps the order `ORDER BY id` gave, `down.sql` gives every row its old ID back, and the key of
-- a decision e-mail, which names the request by its `rowid` (`decision-email.server.ts`), is the
-- same for a request decided before this migration as it was then. The schema has no trigger to
-- drop and make again. The comments on the columns stay in the migrations that added them.

PRAGMA foreign_keys = OFF;

BEGIN;

-- Each counted table's new IDs, by its old ones. The maps are dropped at the end.
CREATE TEMP TABLE ids_administrators (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_administrators (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM administrators;
CREATE TEMP TABLE ids_requests (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_requests (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM requests;
CREATE TEMP TABLE ids_codes (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_codes (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM codes;
CREATE TEMP TABLE ids_request_events (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_request_events (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM request_events;
CREATE TEMP TABLE ids_limit_events (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_limit_events (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM limit_events;

-- administrators
CREATE TABLE administrators_new (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  display_name TEXT,
  added_by TEXT,
  added_at TEXT NOT NULL,
  removed_at TEXT
) STRICT;

INSERT INTO administrators_new (rowid, id, email, display_name, added_by, added_at, removed_at)
SELECT
  t.id,
  (SELECT new FROM ids_administrators WHERE old = t.id),
  t.email,
  t.display_name,
  t.added_by,
  t.added_at,
  t.removed_at
FROM administrators AS t
ORDER BY t.id;
DROP TABLE administrators;
ALTER TABLE administrators_new RENAME TO administrators;
CREATE UNIQUE INDEX administrators_listed_email ON administrators (email) WHERE removed_at IS NULL;

-- requests
CREATE TABLE requests_new (
  id TEXT PRIMARY KEY NOT NULL,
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
  decided_by TEXT REFERENCES administrators (id),
  decision_mailed_at TEXT,
  form_key_hash TEXT
) STRICT;

INSERT INTO requests_new (rowid, id, first_name, last_name, contact_email, kind, message, source,
  form_token_hash, proposed_address, created_at, verified_at, done_at, created_address,
  declined_at, decline_reason, decided_by, decision_mailed_at, form_key_hash)
SELECT
  t.id,
  (SELECT new FROM ids_requests WHERE old = t.id),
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
  (SELECT new FROM ids_administrators WHERE old = t.decided_by),
  t.decision_mailed_at,
  t.form_key_hash
FROM requests AS t
ORDER BY t.id;
DROP TABLE requests;
ALTER TABLE requests_new RENAME TO requests;
CREATE UNIQUE INDEX requests_one_waiting ON requests (contact_email)
  WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL;
CREATE UNIQUE INDEX requests_form_token ON requests (form_token_hash)
  WHERE form_token_hash IS NOT NULL;
CREATE INDEX requests_unverified ON requests (created_at) WHERE verified_at IS NULL;
CREATE UNIQUE INDEX requests_form_key ON requests (form_key_hash)
  WHERE form_key_hash IS NOT NULL;

-- codes
CREATE TABLE codes_new (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sent_at TEXT,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used_at TEXT,
  send_failed_at TEXT
) STRICT;

INSERT INTO codes_new (rowid, id, request_id, code_hash, created_at, sent_at, expires_at,
  attempts, used_at, send_failed_at)
SELECT
  t.id,
  (SELECT new FROM ids_codes WHERE old = t.id),
  (SELECT new FROM ids_requests WHERE old = t.request_id),
  t.code_hash,
  t.created_at,
  t.sent_at,
  t.expires_at,
  t.attempts,
  t.used_at,
  t.send_failed_at
FROM codes AS t
ORDER BY t.id;
DROP TABLE codes;
ALTER TABLE codes_new RENAME TO codes;
CREATE INDEX codes_request ON codes (request_id);

-- request_events
CREATE TABLE request_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined')),
  administrator_id TEXT REFERENCES administrators (id),
  at TEXT NOT NULL,
  CHECK ((kind = 'mail_failed') = (mail IS NOT NULL)),
  CHECK ((kind = 'mail_failed') = (administrator_id IS NULL))
) STRICT;

INSERT INTO request_events_new (rowid, id, request_id, kind, mail, administrator_id, at)
SELECT
  t.id,
  (SELECT new FROM ids_request_events WHERE old = t.id),
  (SELECT new FROM ids_requests WHERE old = t.request_id),
  t.kind,
  t.mail,
  (SELECT new FROM ids_administrators WHERE old = t.administrator_id),
  t.at
FROM request_events AS t
ORDER BY t.id;
DROP TABLE request_events;
ALTER TABLE request_events_new RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

-- limit_events
CREATE TABLE limit_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('form', 'code', 'public_mail')),
  key TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

INSERT INTO limit_events_new (rowid, id, kind, key, at)
SELECT
  t.id,
  (SELECT new FROM ids_limit_events WHERE old = t.id),
  t.kind,
  t.key,
  t.at
FROM limit_events AS t
ORDER BY t.id;
DROP TABLE limit_events;
ALTER TABLE limit_events_new RENAME TO limit_events;
CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);

DROP TABLE ids_administrators;
DROP TABLE ids_requests;
DROP TABLE ids_codes;
DROP TABLE ids_request_events;
DROP TABLE ids_limit_events;

COMMIT;

PRAGMA foreign_keys = ON;
