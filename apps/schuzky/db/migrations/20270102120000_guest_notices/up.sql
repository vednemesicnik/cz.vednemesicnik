-- data-table/transaction: none
--
-- The app's own e-mails to guests outside the domain about a confirmed meeting.
--
-- `notices` takes three more kinds and remembers what each of these e-mails said: `told_starts_at`
-- and `told_ends_at` on the Prague wall clock, as the event's are, and `told_place`, empty for a
-- meeting without one. The next e-mail to the same guest says what differs from it. A
-- `date-dropped` names the date that holds no more, and so does a `cancellation` of a meeting
-- whose event Google deleted; every other notice has none of the three.
--
-- `meetings.has_guest_news` marks a meeting whose guests may have something to be told: set in
-- the transaction that records an outcome (a date confirmed, moved or deleted, another place, a
-- cancellation), cleared in the one that writes the e-mails. A meeting confirmed before this
-- migration has no mark, so nobody is written to until it changes.

PRAGMA foreign_keys = OFF;

BEGIN;

-- The rows already here are of the kinds that stay and tell nothing, so every `CHECK` takes them.
CREATE TABLE notices_new (
  id TEXT PRIMARY KEY NOT NULL,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  invitee_id TEXT REFERENCES invitees (id) ON DELETE CASCADE,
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
      'cancellation-warning',
      'date-confirmed',
      'meeting-changed',
      'date-dropped'
    )
  ),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL,
  mail_key TEXT NOT NULL UNIQUE,
  told_starts_at TEXT,
  told_ends_at TEXT,
  told_place TEXT,
  CHECK (kind = 'vote-confirmation' OR invitee_id IS NOT NULL),
  CHECK ((told_starts_at IS NULL) = (told_ends_at IS NULL)),
  CHECK (
    kind NOT IN ('date-confirmed', 'meeting-changed', 'date-dropped') OR told_starts_at IS NOT NULL
  ),
  CHECK (kind NOT IN ('date-confirmed', 'meeting-changed') OR told_place IS NOT NULL)
) STRICT;

INSERT INTO notices_new (rowid, id, meeting_key, invitee_id, organiser_email, kind, status, created_at, mail_key)
SELECT
  t.rowid,
  t.id,
  t.meeting_key,
  t.invitee_id,
  t.organiser_email,
  t.kind,
  t.status,
  t.created_at,
  t.mail_key
FROM notices AS t
ORDER BY t.rowid;
DROP TABLE notices;
ALTER TABLE notices_new RENAME TO notices;
CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);

ALTER TABLE meetings ADD COLUMN has_guest_news INTEGER NOT NULL DEFAULT 0
  CHECK (has_guest_news IN (0, 1));

COMMIT;

PRAGMA foreign_keys = ON;
