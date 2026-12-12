-- The organiser's attempt to cancel a confirmed meeting by deleting its event (#1396,
-- `architecture.md` § Cancelling a confirmed meeting): UTC as ISO 8601 text with milliseconds.
--
-- `delete_sent_at` is written before `events.delete` is called and goes back to what it was when
-- Google refuses. Alone, it means the answer is not known: an event read as deleted then ends with
-- the meeting cancelled. `delete_failed_at` is when the event turned out to be there still, five
-- minutes or more after the delete was sent; the next attempt clears it.
ALTER TABLE calendar_events ADD COLUMN delete_sent_at TEXT;
ALTER TABLE calendar_events ADD COLUMN delete_failed_at TEXT;
