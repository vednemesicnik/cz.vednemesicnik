-- The meetings, what they propose and whom they invite, the guests' links, the groups offered for
-- invitation and the e-mails the app sends on an organiser's behalf (#1350).
--
-- Instants are UTC as ISO 8601 text with milliseconds, as in the first migration. A date or a time
-- of a meeting is the association's wall clock in Europe/Prague, never an instant: a proposed
-- 18:00 stays 18:00 whatever the offset is that day.

-- One meeting. `key` is the random part of its address, `/m/{key}`. `deadline` is the last day of
-- voting, a Prague date (`2026-11-27`). `submission_key` is the form's own, sent with it, so a
-- second press of _Založit a pozvat_ while the first one's invitations go out finds the meeting the
-- first one saved instead of creating another; the key is the organiser's own, so one another
-- organiser happens to send creates a meeting rather than failing.
CREATE TABLE meetings (
  key TEXT PRIMARY KEY,
  organiser_email TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  place TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  has_meet INTEGER NOT NULL,
  are_votes_visible INTEGER NOT NULL,
  deadline TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('voting', 'pick', 'confirmed', 'cancelled', 'past')),
  created_at TEXT NOT NULL,
  submission_key TEXT NOT NULL,
  UNIQUE (organiser_email, submission_key)
) STRICT;

-- Counts the meetings an organiser created since the start of a Prague day (`security.md` § The
-- app as a mailer).
CREATE INDEX meetings_organiser_created_at ON meetings (organiser_email, created_at);

-- A proposed date: its start on the Prague wall clock (`2026-12-01T18:00`). The meeting's length
-- gives its end.
CREATE TABLE slots (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,
  UNIQUE (meeting_key, starts_at)
) STRICT;

-- Everybody any meeting invites, once per address, lower-cased. `kind` is `domain` for an account
-- on AUTHORIZED_DOMAIN and `guest` for anybody else. A domain person's name comes from the
-- directory; a guest's stays empty until they give it, never typed by the organiser.
CREATE TABLE people (
  email TEXT PRIMARY KEY,
  name TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('domain', 'guest'))
) STRICT;

-- Who a meeting invites, the organiser included, once each. `via_group` is the group whose
-- expansion first brought them, empty for somebody invited by their own address. A group expands
-- once, when the meeting is saved: a later change of the group changes nothing here.
CREATE TABLE invitees (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  email TEXT NOT NULL REFERENCES people (email),
  via_group TEXT,
  UNIQUE (meeting_key, email)
) STRICT;

-- A guest's personal link to one meeting: only the SHA-256 of its 32 random bytes, as hex, so the
-- database alone opens nothing. Its end is not stored: it follows from the meeting when the link
-- is opened (`security.md` § Guests and their links). `revoked_at` is set when a new link replaces
-- it.
CREATE TABLE guest_links (
  id INTEGER PRIMARY KEY,
  invitee_id INTEGER NOT NULL REFERENCES invitees (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
) STRICT;

CREATE INDEX guest_links_invitee_id ON guest_links (invitee_id);

-- The Google groups the invitee search offers and a meeting may invite. The code holds none; an
-- administrator lists them in Settings. `name` is the group's name as the directory last gave it.
CREATE TABLE invitable_groups (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  added_at TEXT NOT NULL
) STRICT;

-- One row per e-mail the app sends on an organiser's behalf, written in the same transaction as
-- what it is about, so the daily cap counts an e-mail before it leaves and two quick saves cannot
-- both slip under it. `status` is `pending` until the mail line answers, then `sent` or `failed`:
-- a failed invitation is recorded here and never undoes its meeting. The rows go with their
-- meeting. `kind` names the five e-mails of `architecture.md` § E-mail, so those that come later
-- count against the same cap without rebuilding the table.
CREATE TABLE notices (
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

-- Counts the e-mails sent on an organiser's behalf since the start of a Prague day.
CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);
