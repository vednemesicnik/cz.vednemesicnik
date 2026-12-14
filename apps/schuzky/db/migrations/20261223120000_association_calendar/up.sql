-- The calendar confirmed meetings are written into, picked by an administrator in Settings
-- (`16i`, #1442).
--
-- At most one row. No row: none has been picked yet, and the pick is only ever changed, never taken
-- back. `calendar_id` is Google's id of the calendar. `name` is what Google last called it, so the
-- page can be drawn without asking Google.
CREATE TABLE association_calendar (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  calendar_id TEXT NOT NULL,
  name TEXT NOT NULL,
  chosen_at TEXT NOT NULL
) STRICT;
