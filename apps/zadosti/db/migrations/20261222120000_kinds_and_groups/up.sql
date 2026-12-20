-- data-table/transaction: none
--
-- Every request has a kind of request, and each kind is decided by a Google group set in
-- Settings (#1586). Times are UTC instants as ISO 8601 text with milliseconds, as in the first
-- migration.
--
-- `requests` and `request_events` are rebuilt, as `packages/server-kit/docs/migrations.md`
-- § Rebuilding a table says, with every row's `rowid` copied, since a decision e-mail's key names
-- the request by it (`decision-email.server.ts`).

PRAGMA foreign_keys = OFF;

BEGIN;

-- Everybody who signed in to the administration, the administrator and the members of the kinds'
-- groups alike: who a decision, a correction or a change of a group names. `administrators` stays
-- as the history of `ADMIN_EMAIL`, which every start reconciles, and nothing refers to it any
-- more. A person is seeded from each administrator's address under the oldest row's ID, so a
-- reference keeps its value, with the newest name Google gave that address; the other rows of the
-- same address are mapped to it.
CREATE TABLE people (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  first_seen_at TEXT NOT NULL
) STRICT;

INSERT INTO people (id, email, display_name, first_seen_at)
SELECT a.id, a.email,
  (SELECT b.display_name FROM administrators AS b
   WHERE b.email = a.email AND b.display_name IS NOT NULL
   ORDER BY b.rowid DESC LIMIT 1),
  a.added_at
FROM administrators AS a
WHERE a.rowid = (SELECT min(b.rowid) FROM administrators AS b WHERE b.email = a.email)
ORDER BY a.rowid;

CREATE TEMP TABLE ids_people (old TEXT PRIMARY KEY, new TEXT NOT NULL);
INSERT INTO ids_people (old, new)
SELECT a.id, p.id FROM administrators AS a JOIN people AS p ON p.email = a.email;

-- requests: `kind` is the kind of request, one the code names (`app/domain/request-kinds.ts`),
-- so a new kind needs no rebuild. What was `kind`, _member_ or _editor-in-chief_, is the account
-- request's `account_role`, which only an account request has.
CREATE TABLE requests_new (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  first_name TEXT NOT NULL CHECK (length(first_name) BETWEEN 1 AND 60),
  last_name TEXT NOT NULL CHECK (length(last_name) BETWEEN 1 AND 60),
  contact_email TEXT NOT NULL,
  account_role TEXT CHECK (account_role IN ('member', 'editor_in_chief')),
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
  decided_by TEXT REFERENCES people (id),
  decision_mailed_at TEXT,
  form_key_hash TEXT,
  CHECK ((kind = 'account') = (account_role IS NOT NULL))
) STRICT;

INSERT INTO requests_new (rowid, id, kind, first_name, last_name, contact_email, account_role,
  message, source, form_token_hash, proposed_address, created_at, verified_at, done_at,
  created_address, declined_at, decline_reason, decided_by, decision_mailed_at, form_key_hash)
SELECT
  t.rowid,
  t.id,
  'account',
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
  (SELECT new FROM ids_people WHERE old = t.decided_by),
  t.decision_mailed_at,
  t.form_key_hash
FROM requests AS t
ORDER BY t.rowid;
DROP TABLE requests;
ALTER TABLE requests_new RENAME TO requests;
-- One waiting request per kind and address (product § Rules every screen follows).
CREATE UNIQUE INDEX requests_one_waiting ON requests (kind, contact_email)
  WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL;
CREATE UNIQUE INDEX requests_form_token ON requests (form_token_hash)
  WHERE form_token_hash IS NOT NULL;
CREATE INDEX requests_unverified ON requests (created_at) WHERE verified_at IS NULL;
CREATE UNIQUE INDEX requests_form_key ON requests (form_key_hash)
  WHERE form_key_hash IS NOT NULL;

-- request_events: who corrected or decided is a person.
CREATE TABLE request_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined')),
  person_id TEXT REFERENCES people (id),
  at TEXT NOT NULL,
  CHECK ((kind = 'mail_failed') = (mail IS NOT NULL)),
  CHECK ((kind = 'mail_failed') = (person_id IS NULL))
) STRICT;

INSERT INTO request_events_new (rowid, id, request_id, kind, mail, person_id, at)
SELECT
  t.rowid,
  t.id,
  t.request_id,
  t.kind,
  t.mail,
  (SELECT new FROM ids_people WHERE old = t.administrator_id),
  t.at
FROM request_events AS t
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_new RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

DROP TABLE ids_people;

-- The Google group that decides a kind, one at most per kind (`20f`). A kind without a row has no
-- group: the account request is then decided by the administrator alone.
CREATE TABLE kind_groups (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL UNIQUE,
  group_email TEXT NOT NULL
) STRICT;

-- Every change of a kind's group, kept for good (`20f`, _Historii nelze mazat_): `old_group` is
-- empty when one was set, `new_group` when it was removed.
CREATE TABLE group_changes (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  old_group TEXT,
  new_group TEXT,
  person_id TEXT NOT NULL REFERENCES people (id),
  at TEXT NOT NULL,
  CHECK (old_group IS NOT new_group)
) STRICT;

COMMIT;

PRAGMA foreign_keys = ON;
