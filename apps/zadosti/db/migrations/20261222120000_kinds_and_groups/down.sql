-- data-table/transaction: none
--
-- Back to one kind of request decided by the administrators: a request of another kind goes, a
-- person who is not an administrator is listed as a removed one, so the history keeps naming them,
-- and the groups and their changes go.

PRAGMA foreign_keys = OFF;

BEGIN;

INSERT INTO administrators (id, email, display_name, added_by, added_at, removed_at)
SELECT p.id, p.email, p.display_name, NULL, p.first_seen_at, p.first_seen_at
FROM people AS p
WHERE NOT EXISTS (SELECT 1 FROM administrators AS a WHERE a.id = p.id)
ORDER BY p.rowid;

-- With the keys off, nothing cascades: the codes go by hand.
DELETE FROM codes WHERE request_id IN (SELECT id FROM requests WHERE kind <> 'account');
DELETE FROM requests WHERE kind <> 'account';

CREATE TABLE requests_old (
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

INSERT INTO requests_old (rowid, id, first_name, last_name, contact_email, kind, message, source,
  form_token_hash, proposed_address, created_at, verified_at, done_at, created_address,
  declined_at, decline_reason, decided_by, decision_mailed_at, form_key_hash)
SELECT rowid, id, first_name, last_name, contact_email, account_role, message, source,
  form_token_hash, proposed_address, created_at, verified_at, done_at, created_address,
  declined_at, decline_reason, decided_by, decision_mailed_at, form_key_hash
FROM requests
ORDER BY rowid;
DROP TABLE requests;
ALTER TABLE requests_old RENAME TO requests;
CREATE UNIQUE INDEX requests_one_waiting ON requests (contact_email)
  WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL;
CREATE UNIQUE INDEX requests_form_token ON requests (form_token_hash)
  WHERE form_token_hash IS NOT NULL;
CREATE INDEX requests_unverified ON requests (created_at) WHERE verified_at IS NULL;
CREATE UNIQUE INDEX requests_form_key ON requests (form_key_hash)
  WHERE form_key_hash IS NOT NULL;

CREATE TABLE request_events_old (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined')),
  administrator_id TEXT REFERENCES administrators (id),
  at TEXT NOT NULL,
  CHECK ((kind = 'mail_failed') = (mail IS NOT NULL)),
  CHECK ((kind = 'mail_failed') = (administrator_id IS NULL))
) STRICT;

INSERT INTO request_events_old (rowid, id, request_id, kind, mail, administrator_id, at)
SELECT e.rowid, e.id, e.request_id, e.kind, e.mail, e.person_id, e.at
FROM request_events AS e
WHERE EXISTS (SELECT 1 FROM requests AS r WHERE r.id = e.request_id)
ORDER BY e.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_old RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

DROP TABLE group_changes;
DROP TABLE kind_groups;
DROP TABLE people;

COMMIT;

PRAGMA foreign_keys = ON;
