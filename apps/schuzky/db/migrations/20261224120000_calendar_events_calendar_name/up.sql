-- What the calendar an event is in is called (#1449).
--
-- `calendar_id` is written with the attempt, before Google is called, so a lost answer is looked for
-- in the calendar it was asked of even after another one is picked; `calendar_name` goes with it, for
-- the dialogs that name the calendar. Both stay with the event for good, the name as Google last
-- gave it while the calendar was the picked one.
ALTER TABLE calendar_events ADD COLUMN calendar_name TEXT NOT NULL DEFAULT '';
