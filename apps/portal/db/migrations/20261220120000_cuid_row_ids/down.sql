-- data-table/transaction: none
--
-- Undoes `up.sql`: every table is rebuilt with counted integers again, numbered in the order its
-- rows were written. Same frame as `up.sql`, for the same reason.

PRAGMA foreign_keys = OFF;

BEGIN;

-- Each table's integers again, in the order the rows were written, by their CUIDs.
CREATE TEMP TABLE ids_sections (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_sections (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM sections;
CREATE TEMP TABLE ids_administrators (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_administrators (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM administrators;
CREATE TEMP TABLE ids_links (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_links (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM links;
CREATE TEMP TABLE ids_guides (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_guides (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM guides;
CREATE TEMP TABLE ids_guide_events (new TEXT PRIMARY KEY, old INTEGER NOT NULL UNIQUE);
INSERT INTO ids_guide_events (new, old)
SELECT id, row_number() OVER (ORDER BY rowid) FROM guide_events;

-- sections
CREATE TABLE sections_old (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  group_email TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL,
  keeps_content INTEGER NOT NULL DEFAULT 0 CHECK (keeps_content IN (0, 1)),
  created_at TEXT NOT NULL
) STRICT;

INSERT INTO sections_old (id, name, group_email, position, keeps_content, created_at)
SELECT
  (SELECT old FROM ids_sections WHERE new = t.id),
  t.name,
  t.group_email,
  t.position,
  t.keeps_content,
  t.created_at
FROM sections AS t
ORDER BY t.rowid;
DROP TABLE sections;
ALTER TABLE sections_old RENAME TO sections;
CREATE UNIQUE INDEX sections_keeps_content ON sections (keeps_content) WHERE keeps_content = 1;

-- administrators
CREATE TABLE administrators_old (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  added_by TEXT,
  added_at TEXT NOT NULL
) STRICT;

INSERT INTO administrators_old (id, email, added_by, added_at)
SELECT
  (SELECT old FROM ids_administrators WHERE new = t.id),
  t.email,
  t.added_by,
  t.added_at
FROM administrators AS t
ORDER BY t.rowid;
DROP TABLE administrators;
ALTER TABLE administrators_old RENAME TO administrators;

-- links
CREATE TABLE links_old (
  id INTEGER PRIMARY KEY,
  section_id INTEGER REFERENCES sections (id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  description TEXT,
  position INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  removed_at TEXT
) STRICT;

INSERT INTO links_old (id, section_id, label, url, description, position, version, updated_by,
  updated_at, removed_at)
SELECT
  (SELECT old FROM ids_links WHERE new = t.id),
  (SELECT old FROM ids_sections WHERE new = t.section_id),
  t.label,
  t.url,
  t.description,
  t.position,
  t.version,
  t.updated_by,
  t.updated_at,
  t.removed_at
FROM links AS t
ORDER BY t.rowid;
DROP TABLE links;
ALTER TABLE links_old RENAME TO links;
CREATE INDEX links_section_position ON links (section_id, position);
CREATE INDEX links_updated_by ON links (updated_by);

-- guides
CREATE TABLE guides_old (
  id INTEGER PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  section_id INTEGER REFERENCES sections (id),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

INSERT INTO guides_old (id, key, title, body, section_id, version, created_at, updated_by,
  updated_at)
SELECT
  (SELECT old FROM ids_guides WHERE new = t.id),
  t.key,
  t.title,
  t.body,
  (SELECT old FROM ids_sections WHERE new = t.section_id),
  t.version,
  t.created_at,
  t.updated_by,
  t.updated_at
FROM guides AS t
ORDER BY t.rowid;
DROP TABLE guides;
ALTER TABLE guides_old RENAME TO guides;
CREATE INDEX guides_section ON guides (section_id);
CREATE INDEX guides_updated_by ON guides (updated_by);

-- guide_events
CREATE TABLE guide_events_old (
  id INTEGER PRIMARY KEY,
  guide_id INTEGER NOT NULL REFERENCES guides (id) ON DELETE CASCADE,
  kind TEXT NOT NULL
    CHECK (kind IN ('created', 'imported', 'edited', 'shared', 'unshared', 'moved')),
  actor_email TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

INSERT INTO guide_events_old (id, guide_id, kind, actor_email, at)
SELECT
  (SELECT old FROM ids_guide_events WHERE new = t.id),
  (SELECT old FROM ids_guides WHERE new = t.guide_id),
  t.kind,
  t.actor_email,
  t.at
FROM guide_events AS t
ORDER BY t.rowid;
DROP TABLE guide_events;
ALTER TABLE guide_events_old RENAME TO guide_events;
CREATE INDEX guide_events_guide ON guide_events (guide_id, at);
CREATE INDEX guide_events_actor ON guide_events (actor_email);
CREATE INDEX guide_events_at ON guide_events (at);

DROP TABLE ids_sections;
DROP TABLE ids_administrators;
DROP TABLE ids_links;
DROP TABLE ids_guides;
DROP TABLE ids_guide_events;

COMMIT;

PRAGMA foreign_keys = ON;
