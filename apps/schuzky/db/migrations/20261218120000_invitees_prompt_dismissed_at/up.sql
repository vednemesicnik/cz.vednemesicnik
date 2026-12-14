-- When a guest put the nudge to ask for an account away (`13b`, #1359). It holds for their one
-- meeting, so it sits on the invitee's row and goes with it; NULL until then.
ALTER TABLE invitees ADD COLUMN prompt_dismissed_at TEXT;
