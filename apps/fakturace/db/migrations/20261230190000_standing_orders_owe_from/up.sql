-- The first day a standing order owes an invoice for, a Prague day: the day it was set up, switched
-- on again or given another schedule. A day before it has passed and is never issued. `NULL` on a
-- rule older than this record, which owes from its start.
ALTER TABLE recurrence_plans ADD COLUMN owes_from TEXT;
