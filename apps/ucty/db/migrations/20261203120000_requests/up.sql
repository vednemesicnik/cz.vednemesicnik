-- The applicants' requests, the codes that prove their contact address and the counters of the
-- public page's limits (#1178).
--
-- Times are UTC instants as ISO 8601 text with milliseconds, as in the first migration.

-- A request's state comes from its timestamps (product § States): Neověřená while `verified_at`
-- is empty, Čeká once it is set, Založeno with `done_at`, Zamítnuto with `declined_at`. The
-- decision's columns are here from the start because the index of waiting requests reads them.
-- `contact_email` is stored lower-cased. `form_token_hash` is the SHA-256 of the token in the
-- applicant's `ucty_request` cookie, which binds the code step to this row; the token itself is
-- never stored. `proposed_address` is computed when the code is entered.
CREATE TABLE requests (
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
  decided_by INTEGER REFERENCES administrators (id)
) STRICT;

-- One waiting request per address (product § Rules every screen follows).
CREATE UNIQUE INDEX requests_one_waiting ON requests (contact_email)
  WHERE verified_at IS NOT NULL AND done_at IS NULL AND declined_at IS NULL;

CREATE UNIQUE INDEX requests_form_token ON requests (form_token_hash)
  WHERE form_token_hash IS NOT NULL;

-- What the hourly sweep deletes.
CREATE INDEX requests_unverified ON requests (created_at) WHERE verified_at IS NULL;

-- The codes sent for a request; only the newest one counts. `sent_at` is set once the mail
-- service took the e-mail, so a code without it is one whose e-mail failed. The code itself is
-- never stored, only its SHA-256.
CREATE TABLE codes (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sent_at TEXT,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used_at TEXT
) STRICT;

CREATE INDEX codes_request ON codes (request_id);

-- One row per counted event of the public page's limits (product § Limits): a form from an IP
-- address, a code to a contact address, an e-mail started under the daily cap (`key` empty).
-- Deleted after 24 hours by the hourly sweep.
CREATE TABLE limit_events (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('form', 'code', 'public_mail')),
  key TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);
