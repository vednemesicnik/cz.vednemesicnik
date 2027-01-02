-- data-table/transaction: none
--
-- Undoes `up.sql`.

PRAGMA foreign_keys = OFF;

BEGIN;

-- meetings
CREATE TABLE meetings_old (
  key TEXT PRIMARY KEY NOT NULL,
  organiser_email TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  place TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  has_meet INTEGER NOT NULL CHECK (has_meet IN (0, 1)),
  are_votes_visible INTEGER NOT NULL CHECK (are_votes_visible IN (0, 1)),
  deadline TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('voting', 'pick', 'confirmed', 'cancelled', 'past')),
  created_at TEXT NOT NULL,
  submission_key TEXT NOT NULL,
  cancelled_at TEXT,
  is_abandoned INTEGER NOT NULL DEFAULT 0 CHECK (is_abandoned IN (0, 1)),
  UNIQUE (organiser_email, submission_key)
) STRICT;

INSERT INTO meetings_old (rowid, key, organiser_email, title, description, place, duration_minutes, has_meet, are_votes_visible, deadline, state, created_at, submission_key, cancelled_at, is_abandoned)
SELECT
  t.rowid,
  t.key,
  t.organiser_email,
  t.title,
  t.description,
  t.place,
  t.duration_minutes,
  t.has_meet,
  t.are_votes_visible,
  t.deadline,
  t.state,
  t.created_at,
  t.submission_key,
  t.cancelled_at,
  t.is_abandoned
FROM meetings AS t
ORDER BY t.rowid;
DROP TABLE meetings;
ALTER TABLE meetings_old RENAME TO meetings;
CREATE INDEX meetings_organiser_created_at ON meetings (organiser_email, created_at);

-- notices
-- The app's e-mails about a confirmed meeting are of kinds the older app does not know, so their
-- rows go, and with them their count in the organiser's day.
CREATE TABLE notices_old (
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
      'cancellation-warning'
    )
  ),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL,
  mail_key TEXT NOT NULL UNIQUE,
  CHECK (kind = 'vote-confirmation' OR invitee_id IS NOT NULL)
) STRICT;

INSERT INTO notices_old (rowid, id, meeting_key, invitee_id, organiser_email, kind, status, created_at, mail_key)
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
WHERE t.kind NOT IN ('date-confirmed', 'meeting-changed', 'date-dropped')
ORDER BY t.rowid;
DROP TABLE notices;
ALTER TABLE notices_old RENAME TO notices;
CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);

COMMIT;

PRAGMA foreign_keys = ON;
