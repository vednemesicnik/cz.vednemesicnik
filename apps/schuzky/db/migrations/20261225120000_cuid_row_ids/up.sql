-- data-table/transaction: none
--
-- Every row is keyed by a CUID instead of a counted integer (#1539): `id TEXT PRIMARY KEY NOT
-- NULL`, and every column that refers to a row is `TEXT` too, `votes`' key included. The app makes
-- a new row's ID with `newRowId()` and passes it in the `INSERT`. SQLite cannot make a CUID, so
-- the rows already here get an ID of the same shape from SQL: `c` and 23 random hex digits, 24
-- characters, which `isRowId()` accepts.
--
-- Every table that has a counted ID or refers to one is rebuilt, as
-- `packages/server-kit/docs/migrations.md` § Rebuilding a table says, with its old IDs translated
-- through a map per table. Rows are copied in the order they were written, so `ORDER BY rowid`
-- keeps the order `ORDER BY id` gave. `slots` and `pending_votes` had random
-- integers, so their old order says nothing of when they were written, nor does their new `rowid`.
-- The schema has no trigger to drop and make again.
--
-- Besides the IDs:
--   - `meetings.has_meet`, `meetings.are_votes_visible`, `calendar_events.has_meet` and
--     `calendar_events.is_moved` gain `CHECK (x IN (0, 1))`;
--   - `pending_votes.choices`, the JSON `{"<slot id>": "yes" | "maybe" | "no"}`, has its slot IDs
--     translated through the same map as `votes.slot_id`;
--   - `notices.mail_key` is the e-mail's idempotency key, written once with its row and sent with
--     every attempt at it. The rows already here keep the key they were sent under,
--     `{meeting key}:{kind}:{old id}`, so an e-mail the mail service took before this migration
--     is dropped as a repeat when the reminders send it again after it;
--   - `event_detail_changes` keeps its IDs: each travels with its change as a private property of
--     the event in Google Calendar, and is matched when the event is read.
--
-- `calendar_events.starts_at` and `ends_at` stay the Prague wall clock (`2026-12-01T18:00`), as a
-- slot's start is: an event is one of the meeting's dates, not an instant. The comments on the
-- columns stay in the migrations that added them.

PRAGMA foreign_keys = OFF;

BEGIN;

-- Each counted table's new IDs, by its old ones. The maps are dropped at the end.
CREATE TEMP TABLE ids_users (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_users (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM users;
CREATE TEMP TABLE ids_organiser_groups (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_organiser_groups (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM organiser_groups;
CREATE TEMP TABLE ids_invitable_groups (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_invitable_groups (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM invitable_groups;
CREATE TEMP TABLE ids_limit_events (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_limit_events (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM limit_events;
CREATE TEMP TABLE ids_slots (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_slots (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM slots;
CREATE TEMP TABLE ids_invitees (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_invitees (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM invitees;
CREATE TEMP TABLE ids_guest_links (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_guest_links (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM guest_links;
CREATE TEMP TABLE ids_notices (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_notices (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM notices;
CREATE TEMP TABLE ids_open_links (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_open_links (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM open_links;
CREATE TEMP TABLE ids_pending_votes (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_pending_votes (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM pending_votes;
CREATE TEMP TABLE ids_calendar_events (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_calendar_events (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM calendar_events;

-- users
CREATE TABLE users_new (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  admin_since TEXT,
  added_at TEXT NOT NULL,
  last_signed_in_at TEXT
) STRICT;

INSERT INTO users_new (id, email, display_name, admin_since, added_at, last_signed_in_at)
SELECT
  (SELECT new FROM ids_users WHERE old = t.id),
  t.email,
  t.display_name,
  t.admin_since,
  t.added_at,
  t.last_signed_in_at
FROM users AS t
ORDER BY t.id;
DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

-- organiser_groups
CREATE TABLE organiser_groups_new (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  added_at TEXT NOT NULL
) STRICT;

INSERT INTO organiser_groups_new (id, email, name, added_at)
SELECT (SELECT new FROM ids_organiser_groups WHERE old = t.id), t.email, t.name, t.added_at
FROM organiser_groups AS t
ORDER BY t.id;
DROP TABLE organiser_groups;
ALTER TABLE organiser_groups_new RENAME TO organiser_groups;

-- invitable_groups
CREATE TABLE invitable_groups_new (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  added_at TEXT NOT NULL
) STRICT;

INSERT INTO invitable_groups_new (id, email, name, added_at)
SELECT (SELECT new FROM ids_invitable_groups WHERE old = t.id), t.email, t.name, t.added_at
FROM invitable_groups AS t
ORDER BY t.id;
DROP TABLE invitable_groups;
ALTER TABLE invitable_groups_new RENAME TO invitable_groups;

-- limit_events
CREATE TABLE limit_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('link-address', 'link-client', 'open-client')),
  key TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

INSERT INTO limit_events_new (id, kind, key, at)
SELECT (SELECT new FROM ids_limit_events WHERE old = t.id), t.kind, t.key, t.at
FROM limit_events AS t
ORDER BY t.id;
DROP TABLE limit_events;
ALTER TABLE limit_events_new RENAME TO limit_events;
CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);

-- meetings: its key stays, its booleans gain their CHECK
CREATE TABLE meetings_new (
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

INSERT INTO meetings_new (key, organiser_email, title, description, place, duration_minutes,
  has_meet, are_votes_visible, deadline, state, created_at, submission_key, cancelled_at,
  is_abandoned)
SELECT key, organiser_email, title, description, place, duration_minutes, has_meet,
  are_votes_visible, deadline, state, created_at, submission_key, cancelled_at, is_abandoned
FROM meetings
ORDER BY rowid;
DROP TABLE meetings;
ALTER TABLE meetings_new RENAME TO meetings;
CREATE INDEX meetings_organiser_created_at ON meetings (organiser_email, created_at);

-- slots
CREATE TABLE slots_new (
  id TEXT PRIMARY KEY NOT NULL,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,
  UNIQUE (meeting_key, starts_at)
) STRICT;

INSERT INTO slots_new (id, meeting_key, starts_at)
SELECT (SELECT new FROM ids_slots WHERE old = t.id), t.meeting_key, t.starts_at
FROM slots AS t
ORDER BY t.id;
DROP TABLE slots;
ALTER TABLE slots_new RENAME TO slots;

-- invitees
CREATE TABLE invitees_new (
  id TEXT PRIMARY KEY NOT NULL,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  email TEXT NOT NULL REFERENCES people (email),
  via_group TEXT,
  voted_at TEXT,
  arrived_via TEXT NOT NULL DEFAULT 'invitation'
    CHECK (arrived_via IN ('invitation', 'open-link')),
  prompt_dismissed_at TEXT,
  UNIQUE (meeting_key, email)
) STRICT;

INSERT INTO invitees_new (id, meeting_key, email, via_group, voted_at, arrived_via,
  prompt_dismissed_at)
SELECT
  (SELECT new FROM ids_invitees WHERE old = t.id),
  t.meeting_key,
  t.email,
  t.via_group,
  t.voted_at,
  t.arrived_via,
  t.prompt_dismissed_at
FROM invitees AS t
ORDER BY t.id;
DROP TABLE invitees;
ALTER TABLE invitees_new RENAME TO invitees;
CREATE INDEX invitees_email ON invitees (email);

-- guest_links
CREATE TABLE guest_links_new (
  id TEXT PRIMARY KEY NOT NULL,
  invitee_id TEXT NOT NULL REFERENCES invitees (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
) STRICT;

INSERT INTO guest_links_new (id, invitee_id, token_hash, created_at, revoked_at)
SELECT
  (SELECT new FROM ids_guest_links WHERE old = t.id),
  (SELECT new FROM ids_invitees WHERE old = t.invitee_id),
  t.token_hash,
  t.created_at,
  t.revoked_at
FROM guest_links AS t
ORDER BY t.id;
DROP TABLE guest_links;
ALTER TABLE guest_links_new RENAME TO guest_links;
CREATE INDEX guest_links_invitee_id ON guest_links (invitee_id);

-- votes
CREATE TABLE votes_new (
  invitee_id TEXT NOT NULL REFERENCES invitees (id) ON DELETE CASCADE,
  slot_id TEXT NOT NULL REFERENCES slots (id) ON DELETE CASCADE,
  value TEXT NOT NULL CHECK (value IN ('yes', 'maybe', 'no')),
  PRIMARY KEY (invitee_id, slot_id)
) STRICT;

INSERT INTO votes_new (invitee_id, slot_id, value)
SELECT
  (SELECT new FROM ids_invitees WHERE old = t.invitee_id),
  (SELECT new FROM ids_slots WHERE old = t.slot_id),
  t.value
FROM votes AS t
ORDER BY t.rowid;
DROP TABLE votes;
ALTER TABLE votes_new RENAME TO votes;
CREATE INDEX votes_slot_id ON votes (slot_id);

-- notices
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
      'cancellation-warning'
    )
  ),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL,
  mail_key TEXT NOT NULL UNIQUE,
  CHECK (kind = 'vote-confirmation' OR invitee_id IS NOT NULL)
) STRICT;

INSERT INTO notices_new (id, meeting_key, invitee_id, organiser_email, kind, status, created_at,
  mail_key)
SELECT
  (SELECT new FROM ids_notices WHERE old = t.id),
  t.meeting_key,
  (SELECT new FROM ids_invitees WHERE old = t.invitee_id),
  t.organiser_email,
  t.kind,
  t.status,
  t.created_at,
  t.meeting_key || ':' || t.kind || ':' || t.id
FROM notices AS t
ORDER BY t.id;
DROP TABLE notices;
ALTER TABLE notices_new RENAME TO notices;
CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);

-- open_links
CREATE TABLE open_links_new (
  id TEXT PRIMARY KEY NOT NULL,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
) STRICT;

INSERT INTO open_links_new (id, meeting_key, key, created_at, revoked_at)
SELECT
  (SELECT new FROM ids_open_links WHERE old = t.id),
  t.meeting_key,
  t.key,
  t.created_at,
  t.revoked_at
FROM open_links AS t
ORDER BY t.id;
DROP TABLE open_links;
ALTER TABLE open_links_new RENAME TO open_links;
CREATE UNIQUE INDEX open_links_one_open ON open_links (meeting_key) WHERE revoked_at IS NULL;

-- pending_votes: the slot IDs in `choices` go through the slots' map
CREATE TABLE pending_votes_new (
  id TEXT PRIMARY KEY NOT NULL,
  open_link_id TEXT NOT NULL REFERENCES open_links (id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  choices TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  replaced_at TEXT,
  confirmed_at TEXT
) STRICT;

INSERT INTO pending_votes_new (id, open_link_id, email, name, choices, token_hash, created_at,
  replaced_at, confirmed_at)
SELECT
  (SELECT new FROM ids_pending_votes WHERE old = t.id),
  (SELECT new FROM ids_open_links WHERE old = t.open_link_id),
  t.email,
  t.name,
  COALESCE(
    (SELECT json_group_object(map.new, choice.value)
      FROM json_each(t.choices) AS choice
        JOIN ids_slots AS map ON map.old = CAST(choice.key AS INTEGER)),
    '{}'
  ),
  t.token_hash,
  t.created_at,
  t.replaced_at,
  t.confirmed_at
FROM pending_votes AS t
ORDER BY t.id;
DROP TABLE pending_votes;
ALTER TABLE pending_votes_new RENAME TO pending_votes;
CREATE INDEX pending_votes_email ON pending_votes (email, created_at);
CREATE INDEX pending_votes_open_link_id ON pending_votes (open_link_id);

-- calendar_events: its booleans gain their CHECK
CREATE TABLE calendar_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  slot_id TEXT REFERENCES slots (id) ON DELETE SET NULL,
  calendar TEXT NOT NULL CHECK (calendar IN ('association', 'organiser')),
  calendar_id TEXT,
  event_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'created')),
  etag TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  has_meet INTEGER NOT NULL CHECK (has_meet IN (0, 1)),
  is_moved INTEGER NOT NULL DEFAULT 0 CHECK (is_moved IN (0, 1)),
  html_link TEXT,
  meet_link TEXT,
  attempted_at TEXT NOT NULL,
  created_at TEXT,
  deleted_at TEXT,
  delete_sent_at TEXT,
  delete_failed_at TEXT,
  calendar_name TEXT NOT NULL DEFAULT ''
) STRICT;

INSERT INTO calendar_events_new (id, meeting_key, slot_id, calendar, calendar_id, event_id,
  request_id, status, etag, starts_at, ends_at, has_meet, is_moved, html_link, meet_link,
  attempted_at, created_at, deleted_at, delete_sent_at, delete_failed_at, calendar_name)
SELECT
  (SELECT new FROM ids_calendar_events WHERE old = t.id),
  t.meeting_key,
  (SELECT new FROM ids_slots WHERE old = t.slot_id),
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
ORDER BY t.id;
DROP TABLE calendar_events;
ALTER TABLE calendar_events_new RENAME TO calendar_events;
CREATE UNIQUE INDEX calendar_events_live ON calendar_events (meeting_key) WHERE deleted_at IS NULL;

-- event_detail_changes: its own IDs stay, its reference is translated
CREATE TABLE event_detail_changes_new (
  id TEXT PRIMARY KEY NOT NULL,
  calendar_event_id TEXT NOT NULL REFERENCES calendar_events (id) ON DELETE CASCADE,
  title TEXT,
  description TEXT,
  place TEXT,
  sent_at TEXT NOT NULL
) STRICT;

INSERT INTO event_detail_changes_new (id, calendar_event_id, title, description, place, sent_at)
SELECT
  t.id,
  (SELECT new FROM ids_calendar_events WHERE old = t.calendar_event_id),
  t.title,
  t.description,
  t.place,
  t.sent_at
FROM event_detail_changes AS t
ORDER BY t.rowid;
DROP TABLE event_detail_changes;
ALTER TABLE event_detail_changes_new RENAME TO event_detail_changes;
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
