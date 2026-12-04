-- What lets the applicant's pages survive an answer lost on the way (#1238).
--
-- `form_key_hash` is the SHA-256 of the one-time key in the form at `/`: the same form sent again
-- finds the unverified request its first send created, instead of creating a second one with a
-- second code. It goes with `form_token_hash` once the code is entered.
--
-- `request_outcomes` holds what `/sent` says after the right code, by the SHA-256 of the token
-- the browser's `ucty_request` cookie still carries when the answer that replaced it was lost.
-- It is kept one hour, as long as the cookie keeps the outcome.
--
-- Times are UTC instants as ISO 8601 text with milliseconds, as in the first migration.
ALTER TABLE requests ADD COLUMN form_key_hash TEXT;

CREATE UNIQUE INDEX requests_form_key ON requests (form_key_hash)
  WHERE form_key_hash IS NOT NULL;

CREATE TABLE request_outcomes (
  token_hash TEXT PRIMARY KEY,
  contact_email TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('sent', 'waiting')),
  since TEXT NOT NULL,
  source TEXT,
  created_at TEXT NOT NULL
) STRICT;

-- What the hourly sweep deletes.
CREATE INDEX request_outcomes_created ON request_outcomes (created_at);
