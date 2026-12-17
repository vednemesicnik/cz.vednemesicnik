-- data-table/transaction: none
--
-- Undoes `up.sql`: every table is rebuilt with counted integers again, numbered in the order its
-- rows were written, the slot IDs in `pending_votes.choices` with them. `notices` counts with
-- `AUTOINCREMENT` again and loses `mail_key`, and the four booleans lose their `CHECK`. Same frame
-- as `up.sql`, for the same reason.
--
-- A notice migrated by `up.sql` gets its old ID back, so its e-mail's key stays the one it was
-- sent under. A notice written since has no old key: one still pending at the rollback is sent
-- again under a new key and may go twice. The `AUTOINCREMENT` counter starts after the highest ID
-- there is, not after the highest one ever given, which `up.sql` did not keep.

PRAGMA foreign_keys = OFF;

BEGIN;

-- Each table's integers again, in the order the rows were written, by their CUIDs.
CREATE TEMP TABLE ids_users (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_users (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM users;
CREATE TEMP TABLE ids_organiser_groups (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_organiser_groups (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM organiser_groups;
CREATE TEMP TABLE ids_invitable_groups (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_invitable_groups (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM invitable_groups;
CREATE TEMP TABLE ids_limit_events (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_limit_events (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM limit_events;
CREATE TEMP TABLE ids_slots (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_slots (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM slots;
CREATE TEMP TABLE ids_invitees (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_invitees (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM invitees;
CREATE TEMP TABLE ids_guest_links (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_guest_links (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM guest_links;
-- A notice gets back the ID its e-mail's key was made of, the digits after `{key}:{kind}:` of
-- `mail_key`, so the old code makes the same key again. A notice written after `up.sql` has a
-- CUID there and is numbered after the highest ID given back.
CREATE TEMP TABLE ids_notices (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
WITH
  suffixes AS (
    SELECT id, rowid AS written, substr(mail_key, length(meeting_key || ':' || kind || ':') + 1) AS suffix
    FROM notices
  ),
  given_back AS (
    SELECT
      id,
      written,
      CASE WHEN suffix <> '' AND suffix NOT GLOB '*[^0-9]*' THEN CAST(suffix AS INTEGER) END AS old
    FROM suffixes
  )
INSERT INTO ids_notices (new, old)
SELECT
  id,
  coalesce(
    old,
    (SELECT coalesce(max(old), 0) FROM given_back)
      + row_number() OVER (PARTITION BY old IS NULL ORDER BY written)
  )
FROM given_back;
CREATE TEMP TABLE ids_open_links (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_open_links (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM open_links;
CREATE TEMP TABLE ids_pending_votes (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_pending_votes (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM pending_votes;
CREATE TEMP TABLE ids_calendar_events (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_calendar_events (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM calendar_events;

-- users
CREATE TABLE users_old (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  admin_since TEXT,
  added_at TEXT NOT NULL,
  last_signed_in_at TEXT
) STRICT;

INSERT INTO users_old (id, email, display_name, admin_since, added_at, last_signed_in_at)
SELECT
  (SELECT old FROM ids_users WHERE new = t.id),
  t.email,
  t.display_name,
  t.admin_since,
  t.added_at,
  t.last_signed_in_at
FROM users AS t
ORDER BY t.rowid;
DROP TABLE users;
ALTER TABLE users_old RENAME TO users;

-- organiser_groups
CREATE TABLE organiser_groups_old (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  added_at TEXT NOT NULL
) STRICT;

INSERT INTO organiser_groups_old (id, email, name, added_at)
SELECT (SELECT old FROM ids_organiser_groups WHERE new = t.id), t.email, t.name, t.added_at
FROM organiser_groups AS t
ORDER BY t.rowid;
DROP TABLE organiser_groups;
ALTER TABLE organiser_groups_old RENAME TO organiser_groups;

-- invitable_groups
CREATE TABLE invitable_groups_old (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  added_at TEXT NOT NULL
) STRICT;

INSERT INTO invitable_groups_old (id, email, name, added_at)
SELECT (SELECT old FROM ids_invitable_groups WHERE new = t.id), t.email, t.name, t.added_at
FROM invitable_groups AS t
ORDER BY t.rowid;
DROP TABLE invitable_groups;
ALTER TABLE invitable_groups_old RENAME TO invitable_groups;

-- limit_events
CREATE TABLE limit_events_old (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('link-address', 'link-client', 'open-client')),
  key TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

INSERT INTO limit_events_old (id, kind, key, at)
SELECT (SELECT old FROM ids_limit_events WHERE new = t.id), t.kind, t.key, t.at
FROM limit_events AS t
ORDER BY t.rowid;
DROP TABLE limit_events;
ALTER TABLE limit_events_old RENAME TO limit_events;
CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);

-- meetings
CREATE TABLE meetings_old (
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
  cancelled_at TEXT,
  is_abandoned INTEGER NOT NULL DEFAULT 0 CHECK (is_abandoned IN (0, 1)),
  UNIQUE (organiser_email, submission_key)
) STRICT;

INSERT INTO meetings_old (key, organiser_email, title, description, place, duration_minutes,
  has_meet, are_votes_visible, deadline, state, created_at, submission_key, cancelled_at,
  is_abandoned)
SELECT key, organiser_email, title, description, place, duration_minutes, has_meet,
  are_votes_visible, deadline, state, created_at, submission_key, cancelled_at, is_abandoned
FROM meetings
ORDER BY rowid;
DROP TABLE meetings;
ALTER TABLE meetings_old RENAME TO meetings;
CREATE INDEX meetings_organiser_created_at ON meetings (organiser_email, created_at);

-- slots
CREATE TABLE slots_old (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,
  UNIQUE (meeting_key, starts_at)
) STRICT;

INSERT INTO slots_old (id, meeting_key, starts_at)
SELECT (SELECT old FROM ids_slots WHERE new = t.id), t.meeting_key, t.starts_at
FROM slots AS t
ORDER BY t.rowid;
DROP TABLE slots;
ALTER TABLE slots_old RENAME TO slots;

-- invitees
CREATE TABLE invitees_old (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  email TEXT NOT NULL REFERENCES people (email),
  via_group TEXT,
  voted_at TEXT,
  arrived_via TEXT NOT NULL DEFAULT 'invitation'
    CHECK (arrived_via IN ('invitation', 'open-link')),
  prompt_dismissed_at TEXT,
  UNIQUE (meeting_key, email)
) STRICT;

INSERT INTO invitees_old (id, meeting_key, email, via_group, voted_at, arrived_via,
  prompt_dismissed_at)
SELECT
  (SELECT old FROM ids_invitees WHERE new = t.id),
  t.meeting_key,
  t.email,
  t.via_group,
  t.voted_at,
  t.arrived_via,
  t.prompt_dismissed_at
FROM invitees AS t
ORDER BY t.rowid;
DROP TABLE invitees;
ALTER TABLE invitees_old RENAME TO invitees;
CREATE INDEX invitees_email ON invitees (email);

-- guest_links
CREATE TABLE guest_links_old (
  id INTEGER PRIMARY KEY,
  invitee_id INTEGER NOT NULL REFERENCES invitees (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
) STRICT;

INSERT INTO guest_links_old (id, invitee_id, token_hash, created_at, revoked_at)
SELECT
  (SELECT old FROM ids_guest_links WHERE new = t.id),
  (SELECT old FROM ids_invitees WHERE new = t.invitee_id),
  t.token_hash,
  t.created_at,
  t.revoked_at
FROM guest_links AS t
ORDER BY t.rowid;
DROP TABLE guest_links;
ALTER TABLE guest_links_old RENAME TO guest_links;
CREATE INDEX guest_links_invitee_id ON guest_links (invitee_id);

-- votes
CREATE TABLE votes_old (
  invitee_id INTEGER NOT NULL REFERENCES invitees (id) ON DELETE CASCADE,
  slot_id INTEGER NOT NULL REFERENCES slots (id) ON DELETE CASCADE,
  value TEXT NOT NULL CHECK (value IN ('yes', 'maybe', 'no')),
  PRIMARY KEY (invitee_id, slot_id)
) STRICT;

INSERT INTO votes_old (invitee_id, slot_id, value)
SELECT
  (SELECT old FROM ids_invitees WHERE new = t.invitee_id),
  (SELECT old FROM ids_slots WHERE new = t.slot_id),
  t.value
FROM votes AS t
ORDER BY t.rowid;
DROP TABLE votes;
ALTER TABLE votes_old RENAME TO votes;
CREATE INDEX votes_slot_id ON votes (slot_id);

-- notices
CREATE TABLE notices_old (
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

INSERT INTO notices_old (id, meeting_key, invitee_id, organiser_email, kind, status, created_at)
SELECT
  (SELECT old FROM ids_notices WHERE new = t.id),
  t.meeting_key,
  (SELECT old FROM ids_invitees WHERE new = t.invitee_id),
  t.organiser_email,
  t.kind,
  t.status,
  t.created_at
FROM notices AS t
ORDER BY t.rowid;
DROP TABLE notices;
ALTER TABLE notices_old RENAME TO notices;
CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);

-- open_links
CREATE TABLE open_links_old (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
) STRICT;

INSERT INTO open_links_old (id, meeting_key, key, created_at, revoked_at)
SELECT
  (SELECT old FROM ids_open_links WHERE new = t.id),
  t.meeting_key,
  t.key,
  t.created_at,
  t.revoked_at
FROM open_links AS t
ORDER BY t.rowid;
DROP TABLE open_links;
ALTER TABLE open_links_old RENAME TO open_links;
CREATE UNIQUE INDEX open_links_one_open ON open_links (meeting_key) WHERE revoked_at IS NULL;

-- pending_votes
CREATE TABLE pending_votes_old (
  id INTEGER PRIMARY KEY,
  open_link_id INTEGER NOT NULL REFERENCES open_links (id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  choices TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  replaced_at TEXT,
  confirmed_at TEXT
) STRICT;

INSERT INTO pending_votes_old (id, open_link_id, email, name, choices, token_hash, created_at,
  replaced_at, confirmed_at)
SELECT
  (SELECT old FROM ids_pending_votes WHERE new = t.id),
  (SELECT old FROM ids_open_links WHERE new = t.open_link_id),
  t.email,
  t.name,
  COALESCE(
    (SELECT json_group_object(CAST(map.old AS TEXT), choice.value)
      FROM json_each(t.choices) AS choice
        JOIN ids_slots AS map ON map.new = choice.key),
    '{}'
  ),
  t.token_hash,
  t.created_at,
  t.replaced_at,
  t.confirmed_at
FROM pending_votes AS t
ORDER BY t.rowid;
DROP TABLE pending_votes;
ALTER TABLE pending_votes_old RENAME TO pending_votes;
CREATE INDEX pending_votes_email ON pending_votes (email, created_at);
CREATE INDEX pending_votes_open_link_id ON pending_votes (open_link_id);

-- calendar_events
CREATE TABLE calendar_events_old (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  slot_id INTEGER REFERENCES slots (id) ON DELETE SET NULL,
  calendar TEXT NOT NULL CHECK (calendar IN ('association', 'organiser')),
  calendar_id TEXT,
  event_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'created')),
  etag TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  has_meet INTEGER NOT NULL,
  is_moved INTEGER NOT NULL DEFAULT 0,
  html_link TEXT,
  meet_link TEXT,
  attempted_at TEXT NOT NULL,
  created_at TEXT,
  deleted_at TEXT,
  delete_sent_at TEXT,
  delete_failed_at TEXT,
  calendar_name TEXT NOT NULL DEFAULT ''
) STRICT;

INSERT INTO calendar_events_old (id, meeting_key, slot_id, calendar, calendar_id, event_id,
  request_id, status, etag, starts_at, ends_at, has_meet, is_moved, html_link, meet_link,
  attempted_at, created_at, deleted_at, delete_sent_at, delete_failed_at, calendar_name)
SELECT
  (SELECT old FROM ids_calendar_events WHERE new = t.id),
  t.meeting_key,
  (SELECT old FROM ids_slots WHERE new = t.slot_id),
  t.calendar,
  t.calendar_id,
  t.event_id,
  t.request_id,
  t.status,
  t.etag,
  t.starts_at,
  t.ends_at,
  t.has_meet,
  t.is_moved,
  t.html_link,
  t.meet_link,
  t.attempted_at,
  t.created_at,
  t.deleted_at,
  t.delete_sent_at,
  t.delete_failed_at,
  t.calendar_name
FROM calendar_events AS t
ORDER BY t.rowid;
DROP TABLE calendar_events;
ALTER TABLE calendar_events_old RENAME TO calendar_events;
CREATE UNIQUE INDEX calendar_events_live ON calendar_events (meeting_key) WHERE deleted_at IS NULL;

-- event_detail_changes
CREATE TABLE event_detail_changes_old (
  id TEXT PRIMARY KEY,
  calendar_event_id INTEGER NOT NULL REFERENCES calendar_events (id) ON DELETE CASCADE,
  title TEXT,
  description TEXT,
  place TEXT,
  sent_at TEXT NOT NULL
) STRICT;

INSERT INTO event_detail_changes_old (id, calendar_event_id, title, description, place, sent_at)
SELECT
  t.id,
  (SELECT old FROM ids_calendar_events WHERE new = t.calendar_event_id),
  t.title,
  t.description,
  t.place,
  t.sent_at
FROM event_detail_changes AS t
ORDER BY t.rowid;
DROP TABLE event_detail_changes;
ALTER TABLE event_detail_changes_old RENAME TO event_detail_changes;
CREATE INDEX event_detail_changes_calendar_event_id ON event_detail_changes (calendar_event_id);

DROP TABLE ids_users;
DROP TABLE ids_organiser_groups;
DROP TABLE ids_invitable_groups;
DROP TABLE ids_limit_events;
DROP TABLE ids_slots;
DROP TABLE ids_invitees;
DROP TABLE ids_guest_links;
DROP TABLE ids_notices;
DROP TABLE ids_open_links;
DROP TABLE ids_pending_votes;
DROP TABLE ids_calendar_events;

COMMIT;

PRAGMA foreign_keys = ON;
