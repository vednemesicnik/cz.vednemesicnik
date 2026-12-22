-- Undoes `up.sql`. Of an address's two rows for one kind of contribution the later one stays, since
-- it holds longer.
CREATE TABLE roster_dismissals_old (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  contribution TEXT NOT NULL CHECK (contribution IN ('article', 'artworks')),
  dismissed_at TEXT NOT NULL,
  UNIQUE (email, contribution)
) STRICT;

INSERT INTO roster_dismissals_old (rowid, id, email, contribution, dismissed_at)
SELECT rowid, id, email, contribution, dismissed_at
FROM roster_dismissals AS kept
WHERE NOT EXISTS (
  SELECT 1 FROM roster_dismissals AS other
  WHERE other.email = kept.email AND other.contribution = kept.contribution
    AND (other.dismissed_at, other.rowid) > (kept.dismissed_at, kept.rowid)
)
ORDER BY rowid;

DROP TABLE roster_dismissals;
ALTER TABLE roster_dismissals_old RENAME TO roster_dismissals;
