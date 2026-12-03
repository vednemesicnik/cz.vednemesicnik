-- The history of a request beside `verified_at`: corrections, decisions and e-mails that failed
-- (#1209). Times are UTC instants as ISO 8601 text with milliseconds, as in the first migration.
--
-- `mail` says which e-mail failed, and only a `mail_failed` has one. `administrator_id` is who
-- did it: every other event has one, a failed e-mail has nobody.
CREATE TABLE request_events (
  id INTEGER PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES requests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('corrected', 'done', 'declined', 'mail_failed')),
  mail TEXT CHECK (mail IN ('notice', 'done', 'declined')),
  administrator_id INTEGER REFERENCES administrators (id),
  at TEXT NOT NULL,
  CHECK ((kind = 'mail_failed') = (mail IS NOT NULL)),
  CHECK ((kind = 'mail_failed') = (administrator_id IS NULL))
) STRICT;

CREATE INDEX request_events_request ON request_events (request_id);
