-- data-table/transaction: none
--
-- Back to the notices before the e-mails the app sends an organiser by itself, which go.

PRAGMA foreign_keys = OFF;

BEGIN;

DELETE FROM notices WHERE kind IN ('pick-date', 'cancellation-warning');

CREATE TABLE notices_old (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  invitee_id INTEGER REFERENCES invitees (id) ON DELETE CASCADE,
  organiser_email TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (
    kind IN (
      'invitation',
      'reminder',
      'link-again',
      'cancellation',
      'dates-changed',
      'vote-confirmation'
    )
  ),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL,
  CHECK (kind = 'vote-confirmation' OR invitee_id IS NOT NULL)
) STRICT;

INSERT INTO notices_old (id, meeting_key, invitee_id, organiser_email, kind, status, created_at)
SELECT id, meeting_key, invitee_id, organiser_email, kind, status, created_at FROM notices;

DROP TABLE notices;
ALTER TABLE notices_old RENAME TO notices;

CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);

COMMIT;

PRAGMA foreign_keys = ON;
