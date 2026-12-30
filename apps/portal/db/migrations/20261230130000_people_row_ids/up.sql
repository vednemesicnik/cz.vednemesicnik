-- data-table/transaction: none
--
-- A person is a row with an ID of its own (#2055), which a record can refer to, and a link names who
-- changed it last by that row. SQLite cannot make a CUID, so the people already here get one of the
-- same shape from SQL: `c` and 23 random hex digits, which `isRowId()` accepts. `administrators` and
-- `sessions` name the address, which the server kit's shape of them is, and so does `source_answers`,
-- a cache by the address asked for.
--
-- `first_seen_at` is the first sign-in. For the people already here it is their latest one, the only
-- time known of them. The sweep of people alone reads it, to leave out a sign-in under way.

PRAGMA foreign_keys = OFF;

BEGIN;

-- people
CREATE TABLE people_new (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  first_seen_at TEXT NOT NULL
) STRICT;

INSERT INTO people_new (rowid, id, email, display_name, first_seen_at)
SELECT
  t.rowid,
  'c' || substr(lower(hex(randomblob(12))), 1, 23),
  t.email,
  t.display_name,
  t.last_seen_at
FROM people AS t
ORDER BY t.rowid;

-- The sweep keeps whoever a link names, so this finds nobody. It is here because one link without its
-- person would stop the app from starting.
INSERT INTO people_new (id, email, first_seen_at)
SELECT 'c' || substr(lower(hex(randomblob(12))), 1, 23), l.updated_by, min(l.updated_at)
FROM links AS l
WHERE NOT EXISTS (SELECT 1 FROM people AS p WHERE p.email = l.updated_by)
GROUP BY l.updated_by;

DROP TABLE people;
ALTER TABLE people_new RENAME TO people;

-- links
CREATE TABLE links_new (
  id TEXT PRIMARY KEY NOT NULL,
  section_id TEXT REFERENCES sections (id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT,
  position INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL REFERENCES people (id),
  updated_at TEXT NOT NULL,
  removed_at TEXT
) STRICT;

INSERT INTO links_new (rowid, id, section_id, label, url, description, position, version, updated_by, updated_at, removed_at)
SELECT
  t.rowid,
  t.id,
  t.section_id,
  t.label,
  t.url,
  t.description,
  t.position,
  t.version,
  (SELECT p.id FROM people AS p WHERE p.email = t.updated_by),
  t.updated_at,
  t.removed_at
FROM links AS t
ORDER BY t.rowid;
DROP TABLE links;
ALTER TABLE links_new RENAME TO links;
CREATE INDEX links_section_position ON links (section_id, position);
CREATE INDEX links_updated_by ON links (updated_by);

COMMIT;

PRAGMA foreign_keys = ON;
