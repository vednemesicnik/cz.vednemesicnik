-- The organiser's changes of a confirmed meeting's title, description and place (#1386,
-- `architecture.md` § Changing a confirmed meeting's details), each written before `events.patch` is
-- called. `id` travels with the change as a private property of the event, so whoever reads the
-- event with it knows the change landed and writes its texts into the meeting, however long after
-- its answer was lost. A row was sent under the `etag` the event has in `calendar_events`:
-- once another is stored, the change has landed or never can, and the event's rows are deleted, as is
-- one the calendar refused. What is left goes with the event.
--
-- A text is the meeting's own as the organiser wrote it, NULL where they left it as it was; `sent_at`
-- is UTC as ISO 8601 text with milliseconds.
CREATE TABLE event_detail_changes (
  id TEXT PRIMARY KEY,
  calendar_event_id INTEGER NOT NULL REFERENCES calendar_events (id) ON DELETE CASCADE,
  title TEXT,
  description TEXT,
  place TEXT,
  sent_at TEXT NOT NULL
) STRICT;

CREATE INDEX event_detail_changes_calendar_event_id ON event_detail_changes (calendar_event_id);
