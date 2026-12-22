-- data-table/transaction: none
--
-- Undoes `up.sql`. The older schema has no place for a donation request: a company has no name, one
-- address may have several waiting, and nothing would show them. They go with all they hold.

PRAGMA foreign_keys = OFF;

BEGIN;

DELETE FROM codes WHERE request_id IN (SELECT id FROM requests WHERE kind = 'donation');
DELETE FROM request_events WHERE request_id IN (SELECT id FROM requests WHERE kind = 'donation');
DELETE FROM requests WHERE kind = 'donation';
DELETE FROM request_outcomes WHERE donation_year IS NOT NULL;

-- request_outcomes
CREATE TABLE request_outcomes_old (
  token_hash TEXT PRIMARY KEY,
  contact_email TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('sent', 'waiting')),
  since TEXT NOT NULL,
  source TEXT,
  created_at TEXT NOT NULL
) STRICT;

INSERT INTO request_outcomes_old (rowid, token_hash, contact_email, outcome, since, source, created_at)
SELECT
  t.rowid,
  t.token_hash,
  t.contact_email,
  t.outcome,
  t.since,
  t.source,
  t.created_at
FROM request_outcomes AS t
ORDER BY t.rowid;
DROP TABLE request_outcomes;
ALTER TABLE request_outcomes_old RENAME TO request_outcomes;
CREATE INDEX request_outcomes_created ON request_outcomes (created_at);

-- requests
CREATE TABLE requests_old (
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

INSERT INTO requests_old (rowid, id, kind, first_name, last_name, contact_email, account_role, message, source, form_token_hash, proposed_address, created_at, verified_at, done_at, created_address, declined_at, decline_reason, decided_by, decision_mailed_at, form_key_hash)
SELECT
  t.rowid,
  t.id,
  t.kind,
  t.first_name,
  t.last_name,
  t.contact_email,
  t.account_role,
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
  t.decided_by,
  t.decision_mailed_at,
  t.form_key_hash
FROM requests AS t
ORDER BY t.rowid;
DROP TABLE requests;
ALTER TABLE requests_old RENAME TO requests;
CREATE UNIQUE INDEX requests_one_waiting ON requests (kind, contact_email)
  WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL;
CREATE UNIQUE INDEX requests_form_token ON requests (form_token_hash)
  WHERE form_token_hash IS NOT NULL;
CREATE INDEX requests_unverified ON requests (created_at) WHERE verified_at IS NULL;
CREATE UNIQUE INDEX requests_form_key ON requests (form_key_hash)
  WHERE form_key_hash IS NOT NULL;

-- request_events
CREATE TABLE request_events_old (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined')),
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
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_old RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

DROP TABLE donation_accounts;
DROP TABLE donation_details;

COMMIT;

PRAGMA foreign_keys = ON;
