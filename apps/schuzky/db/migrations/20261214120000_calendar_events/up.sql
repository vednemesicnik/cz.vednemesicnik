-- A meeting's event in Google Calendar (#1355, `architecture.md` § Confirming a date). Instants are
-- UTC as ISO 8601 text with milliseconds; `starts_at` and `ends_at` are the Prague wall clock, as a
-- slot's start is.
--
-- `event_id` is chosen by the app (20 random bytes in base32hex) and written here as `pending`
-- before `events.insert` is called, so a retry after a lost answer reads that id instead of
-- inserting a second event. `request_id` is Meet's `createRequest.requestId`, which only keeps the
-- conference from being made twice. `created` once Google has answered; the meeting is _Potvrzeno_
-- from the same transaction. `deleted_at` marks the event deleted in the calendar: the row stays as
-- a tombstone, so the organiser is told, until a date is confirmed again or voting is extended.
CREATE TABLE calendar_events (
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
  deleted_at TEXT
) STRICT;

-- At most one live event per meeting: a pending attempt or the confirmed event. Tombstones are
-- left out, so one can stand beside the next attempt.
CREATE UNIQUE INDEX calendar_events_live ON calendar_events (meeting_key) WHERE deleted_at IS NULL;
