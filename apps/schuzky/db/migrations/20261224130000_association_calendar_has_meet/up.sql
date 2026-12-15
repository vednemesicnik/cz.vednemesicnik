-- Whether an event in the picked calendar may have a Google Meet link, as Google last said, so that a
-- confirmation does not offer what the calendar refuses (#1449).
ALTER TABLE association_calendar ADD COLUMN has_meet INTEGER NOT NULL DEFAULT 1
  CHECK (has_meet IN (0, 1));
