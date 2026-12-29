-- A standing order issues nothing under the name of somebody who is in none of the access groups:
-- it leaves a draft that says why, and waits while the membership service does not answer.

-- Whom the scheduler could not issue a draft under and why: `outside` for an account in no access
-- group, `unverified` for one whose membership could not be checked: for a whole day, unless
-- `detail` names a reason of its own, which left the draft at once. Kept as a name, since the draft
-- tells of that day, whoever signs for the association later.
ALTER TABLE invoice_events ADD COLUMN signer_name TEXT;
ALTER TABLE invoice_events ADD COLUMN signer_standing TEXT
  CHECK (signer_standing IN ('outside', 'unverified'))
  CHECK ((signer_standing IS NULL) = (signer_name IS NULL));

-- When a due invoice of the rule first waited for the check of the signer's membership; `NULL`
-- while nothing waits.
ALTER TABLE recurrence_plans ADD COLUMN waiting_since TEXT;
