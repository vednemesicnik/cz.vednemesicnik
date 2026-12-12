-- The votes (#1351). Instants are UTC as ISO 8601 text with milliseconds, as in the first
-- migration.

-- When the invitee last sent their vote (`13d`, _Odesláno …_); empty until the first one. It
-- stays when a removed date takes votes with it, so a vote sent while the votes were hidden still
-- keeps them from being shown (`product.md` § Votes).
ALTER TABLE invitees ADD COLUMN voted_at TEXT;

-- One invitee's choice for one proposed date. A vote is sent whole and replaces the invitee's
-- earlier rows; a date removed while voting takes its rows with it.
CREATE TABLE votes (
  invitee_id INTEGER NOT NULL REFERENCES invitees (id) ON DELETE CASCADE,
  slot_id INTEGER NOT NULL REFERENCES slots (id) ON DELETE CASCADE,
  value TEXT NOT NULL CHECK (value IN ('yes', 'maybe', 'no')),
  PRIMARY KEY (invitee_id, slot_id)
) STRICT;

CREATE INDEX votes_slot_id ON votes (slot_id);
