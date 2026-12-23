-- The yearly question whether somebody is still in the newsroom (#1591, #1732): when each person was
-- last known to be in it, and the rounds in which they were asked.

-- The last day somebody was known to be in the newsroom (`2026-12-23`): the day they were added,
-- returned, accepted in Žádosti or answered that they are still in it. Missing where the app has
-- recorded no such day, and kept once they leave.
ALTER TABLE roster_people ADD COLUMN confirmed_on TEXT;

-- The acceptances recorded so far, by their day in Prague. The first is of December 2026 and Prague
-- goes over to summer time on 28 March 2027 at 01:00 UTC; the release comes before that summer ends.
UPDATE roster_people SET confirmed_on = (
  SELECT date(
    max(accepted_at),
    CASE WHEN max(accepted_at) < '2027-03-28T01:00' THEN '+1 hour' ELSE '+2 hours' END
  )
  FROM roster_enrolments
  WHERE roster_enrolments.person_id = roster_people.id
);

-- One person's question of one year, with everything that came of it.
--
-- `active_since` is the first day whose sign of activity counts, worked out when the round began and
-- kept, so an issue closed, reopened or removed later does not move it.
--
-- `asked_on` is the day in Prague the question left, once the mail service confirmed it. `ended_at`
-- and `outcome` say how the round ended, and are missing while it runs: `confirmed` when the person
-- answered that they are still in the newsroom or an editor said so, `active` when they showed
-- another sign of it, `left` when they answered that they are leaving or an editor marked them as
-- outside, `dropped` when they did not answer, `returned` when they came back by the link in the
-- notice of the drop. A return keeps the `ended_at` of the drop.
CREATE TABLE activity_rounds (
  id TEXT PRIMARY KEY NOT NULL,
  person_id TEXT NOT NULL REFERENCES roster_people (id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  active_since TEXT NOT NULL,
  asked_on TEXT,
  ended_at TEXT,
  outcome TEXT CHECK (outcome IN ('confirmed', 'active', 'left', 'dropped', 'returned')),
  UNIQUE (person_id, year),
  CHECK ((ended_at IS NULL) = (outcome IS NULL))
) STRICT;

-- The e-mails of a round, one for each step and address. A row is written before its e-mail is sent,
-- and its `id` is the key the mail service knows the e-mail by over every attempt; `sent_at` is when
-- the service confirmed it.
CREATE TABLE activity_notices (
  id TEXT PRIMARY KEY NOT NULL,
  round_id TEXT NOT NULL REFERENCES activity_rounds (id) ON DELETE CASCADE,
  step TEXT NOT NULL CHECK (
    step IN ('question', 'first-reminder', 'second-reminder', 'final-warning', 'drop')
  ),
  email TEXT NOT NULL,
  written_at TEXT NOT NULL,
  sent_at TEXT,
  UNIQUE (round_id, step, email)
) STRICT;
