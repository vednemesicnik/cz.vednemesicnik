-- data-table/transaction: none
--
-- A donor's request for a donation confirmation (#1587). A company asks without a person's name,
-- so only an account request must have one, and `scope` tells apart the requests one address may
-- have waiting: empty for an account, the year and the donor for a donation. `mail` also names
-- the e-mail that ends a request without a confirmation.

PRAGMA foreign_keys = OFF;

BEGIN;

-- requests
CREATE TABLE requests_new (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT '',
  first_name TEXT CHECK (length(first_name) BETWEEN 1 AND 60),
  last_name TEXT CHECK (length(last_name) BETWEEN 1 AND 60),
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
  CHECK ((kind = 'account') = (account_role IS NOT NULL)),
  CHECK ((first_name IS NULL) = (last_name IS NULL)),
  CHECK (kind <> 'account' OR first_name IS NOT NULL)
) STRICT;

INSERT INTO requests_new (rowid, id, kind, first_name, last_name, contact_email, account_role, message, source, form_token_hash, proposed_address, created_at, verified_at, done_at, created_address, declined_at, decline_reason, decided_by, decision_mailed_at, form_key_hash)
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
ALTER TABLE requests_new RENAME TO requests;
CREATE UNIQUE INDEX requests_one_waiting ON requests (kind, contact_email, scope)
  WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL;
CREATE UNIQUE INDEX requests_form_token ON requests (form_token_hash)
  WHERE form_token_hash IS NOT NULL;
CREATE INDEX requests_unverified ON requests (created_at) WHERE verified_at IS NULL;
CREATE UNIQUE INDEX requests_form_key ON requests (form_key_hash)
  WHERE form_key_hash IS NOT NULL;

-- request_events
CREATE TABLE request_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined', 'ended')),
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
  t.person_id,
  t.at
FROM request_events AS t
ORDER BY t.rowid;
DROP TABLE request_events;
ALTER TABLE request_events_new RENAME TO request_events;
CREATE INDEX request_events_request ON request_events (request_id);

-- What a donation request holds beside `requests`, one row for each: the year of the donation, who
-- the donor is and where they live. A person has a date of birth, a sole trader a company number
-- (IČO), a company its name and a number. Deleted with its request.
CREATE TABLE donation_details (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL UNIQUE REFERENCES requests (id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  donor_type TEXT NOT NULL CHECK (donor_type IN ('person', 'sole_trader', 'company')),
  company_name TEXT CHECK (length(company_name) BETWEEN 1 AND 200),
  birth_date TEXT CHECK (length(birth_date) = 10),
  company_number TEXT CHECK (length(company_number) = 8),
  street TEXT NOT NULL CHECK (length(street) BETWEEN 1 AND 200),
  postal_code TEXT NOT NULL CHECK (length(postal_code) = 5),
  city TEXT NOT NULL CHECK (length(city) BETWEEN 1 AND 100),
  CHECK ((donor_type = 'company') = (company_name IS NOT NULL)),
  CHECK ((donor_type = 'person') = (birth_date IS NOT NULL)),
  CHECK ((donor_type = 'person') = (company_number IS NULL))
) STRICT;

-- The accounts a donation came from, in the order the donor wrote them, each without spaces: a
-- Czech number with its bank's code, or an IBAN.
CREATE TABLE donation_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  request_id TEXT NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  account TEXT NOT NULL CHECK (length(account) BETWEEN 1 AND 34),
  UNIQUE (request_id, account)
) STRICT;

-- The year the donor asked for, which the page after the code names (`10m`).
ALTER TABLE request_outcomes ADD COLUMN donation_year INTEGER;

COMMIT;

PRAGMA foreign_keys = ON;
