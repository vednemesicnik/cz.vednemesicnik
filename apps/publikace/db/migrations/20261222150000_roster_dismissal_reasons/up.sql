-- A row of `roster_dismissals` says which of two things it is (#1680), since they hold differently
-- and one address may have both. A `dismissal` is an editor-in-chief's: for twelve months from
-- `dismissed_at` no contribution of that kind proposes the address. An `erasure` is written when
-- somebody is erased from the roster on their request: it holds for what was sent up to
-- `dismissed_at` and for nothing later, and stays when a dismissal beside it is taken back. Its
-- address may be one the erased record did not have, when a contribution carried the same name.
-- Nothing leads from it to the erased person.
--
-- The table is rebuilt for its new UNIQUE, inside the runner's transaction: no row refers to it and
-- no trigger names it. The rows it has do not say which of the two they are, so each stays what
-- holds longer.
CREATE TABLE roster_dismissals_new (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  contribution TEXT NOT NULL CHECK (contribution IN ('article', 'artworks')),
  reason TEXT NOT NULL CHECK (reason IN ('dismissal', 'erasure')),
  dismissed_at TEXT NOT NULL,
  UNIQUE (email, contribution, reason)
) STRICT;

INSERT INTO roster_dismissals_new (rowid, id, email, contribution, reason, dismissed_at)
SELECT rowid, id, email, contribution, 'dismissal', dismissed_at
FROM roster_dismissals
ORDER BY rowid;

DROP TABLE roster_dismissals;
ALTER TABLE roster_dismissals_new RENAME TO roster_dismissals;
