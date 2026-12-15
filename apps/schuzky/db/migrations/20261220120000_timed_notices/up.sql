-- data-table/transaction: none
--
-- The e-mails the app sends an organiser by itself (#1428, `architecture.md` § Background jobs):
-- `pick-date` after voting ended and no date is chosen, and `cancellation-warning` the day before
-- an abandoned meeting is cancelled. Both name the organiser's own row among the invitees.
--
-- SQLite cannot widen a `CHECK` in place, so the table is rebuilt (`apps/publikace/docs/migrations.md`
-- § Rebuilding a table): the runner's transaction is off because `PRAGMA foreign_keys` changes
-- nothing inside one, and the script keeps its own. `AUTOINCREMENT` never gives an id again, not
-- even the last one once its row is deleted: the idempotency keys of the e-mails carry it.

PRAGMA foreign_keys = OFF;

BEGIN;

CREATE TABLE notices_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      'vote-confirmation',
      'pick-date',
      'cancellation-warning'
    )
  ),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL,
  CHECK (kind = 'vote-confirmation' OR invitee_id IS NOT NULL)
) STRICT;

INSERT INTO notices_new (id, meeting_key, invitee_id, organiser_email, kind, status, created_at)
SELECT id, meeting_key, invitee_id, organiser_email, kind, status, created_at FROM notices;

DROP TABLE notices;
ALTER TABLE notices_new RENAME TO notices;

CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);

COMMIT;

PRAGMA foreign_keys = ON;
