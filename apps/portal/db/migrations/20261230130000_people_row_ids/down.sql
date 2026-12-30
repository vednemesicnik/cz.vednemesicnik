-- data-table/transaction: none
--
-- Undoes `up.sql`. The links go first: the address each of them gets back is read from `people` by
-- the ID that goes with it. `last_seen_at` gets the only time there is, the first sign-in, which only
-- the sweep of people reads.

PRAGMA foreign_keys = OFF;

BEGIN;

-- links
CREATE TABLE links_old (
  id TEXT PRIMARY KEY NOT NULL,
  section_id TEXT REFERENCES sections (id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT,
  position INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  removed_at TEXT
) STRICT;

INSERT INTO links_old (rowid, id, section_id, label, url, description, position, version, updated_by, updated_at, removed_at)
SELECT
  t.rowid,
  t.id,
  t.section_id,
  t.label,
  t.url,
  t.description,
  t.position,
  t.version,
  (SELECT p.email FROM people AS p WHERE p.id = t.updated_by),
  t.updated_at,
  t.removed_at
FROM links AS t
ORDER BY t.rowid;
DROP TABLE links;
ALTER TABLE links_old RENAME TO links;
CREATE INDEX links_section_position ON links (section_id, position);
CREATE INDEX links_updated_by ON links (updated_by);

-- people
CREATE TABLE people_old (
  email TEXT PRIMARY KEY,
  display_name TEXT,
  last_seen_at TEXT NOT NULL
) STRICT;

INSERT INTO people_old (rowid, email, display_name, last_seen_at)
SELECT
  t.rowid,
  t.email,
  t.display_name,
  t.first_seen_at
FROM people AS t
ORDER BY t.rowid;
DROP TABLE people;
ALTER TABLE people_old RENAME TO people;

COMMIT;

PRAGMA foreign_keys = ON;
