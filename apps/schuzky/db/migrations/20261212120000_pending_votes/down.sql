-- data-table/transaction: none
--
-- Back to the notices before the open link's form: the confirmations go with `pending_votes`,
-- and `notices` is rebuilt with every invitee required again.

PRAGMA foreign_keys = OFF;

BEGIN;

DROP TABLE pending_votes;

DELETE FROM notices WHERE kind = 'vote-confirmation';

CREATE TABLE notices_old (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  invitee_id INTEGER NOT NULL REFERENCES invitees (id) ON DELETE CASCADE,
  organiser_email TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (
    kind IN ('invitation', 'reminder', 'link-again', 'cancellation', 'dates-changed')
  ),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL
) STRICT;

INSERT INTO notices_old (id, meeting_key, invitee_id, organiser_email, kind, status, created_at)
SELECT id, meeting_key, invitee_id, organiser_email, kind, status, created_at FROM notices;

DROP TABLE notices;
ALTER TABLE notices_old RENAME TO notices;

CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);

DROP TABLE limit_events;

CREATE TABLE limit_events (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('link-address', 'link-client')),
  key TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);

COMMIT;

PRAGMA foreign_keys = ON;
