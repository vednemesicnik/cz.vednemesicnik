-- data-table/transaction: none
--
-- Every row is keyed by a CUID instead of a counted integer (#1537): `id TEXT PRIMARY KEY NOT
-- NULL`, and every column that refers to a row is `TEXT` too. The app makes a new row's ID with
-- `newRowId()` and passes it in the `INSERT`. SQLite cannot make a CUID, so the rows already here
-- get an ID of the same shape from SQL: `c` and 23 random hex digits, 24 characters, which
-- `isRowId()` accepts. `people` and `sessions` were already keyed by text.
--
-- Every table that has an ID or refers to one is rebuilt, as
-- `packages/server-kit/docs/migrations.md` § Rebuilding a table says, with its old IDs translated
-- through a map per table. Rows are copied in the order they were written, so `ORDER BY rowid`
-- keeps the order `ORDER BY id` gave. The schema has no trigger to drop and make again. The
-- comments on the columns stay in the migrations that added them.

PRAGMA foreign_keys = OFF;

BEGIN;

-- Each counted table's new IDs, by its old ones. The maps are dropped at the end.
CREATE TEMP TABLE ids_sections (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_sections (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM sections;
CREATE TEMP TABLE ids_administrators (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_administrators (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM administrators;
CREATE TEMP TABLE ids_links (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_links (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM links;
CREATE TEMP TABLE ids_guides (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_guides (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM guides;
CREATE TEMP TABLE ids_guide_events (old INTEGER PRIMARY KEY, new TEXT NOT NULL UNIQUE);
INSERT INTO ids_guide_events (old, new)
SELECT id, 'c' || substr(lower(hex(randomblob(12))), 1, 23) FROM guide_events;

-- sections
CREATE TABLE sections_new (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE,
  group_email TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL,
  keeps_content INTEGER NOT NULL DEFAULT 0 CHECK (keeps_content IN (0, 1)),
  created_at TEXT NOT NULL
) STRICT;

INSERT INTO sections_new (id, name, group_email, position, keeps_content, created_at)
SELECT
  (SELECT new FROM ids_sections WHERE old = t.id),
  t.name,
  t.group_email,
  t.position,
  t.keeps_content,
  t.created_at
FROM sections AS t
ORDER BY t.id;
DROP TABLE sections;
ALTER TABLE sections_new RENAME TO sections;
CREATE UNIQUE INDEX sections_keeps_content ON sections (keeps_content) WHERE keeps_content = 1;

-- administrators
CREATE TABLE administrators_new (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  added_by TEXT,
  added_at TEXT NOT NULL
) STRICT;

INSERT INTO administrators_new (id, email, added_by, added_at)
SELECT
  (SELECT new FROM ids_administrators WHERE old = t.id),
  t.email,
  t.added_by,
  t.added_at
FROM administrators AS t
ORDER BY t.id;
DROP TABLE administrators;
ALTER TABLE administrators_new RENAME TO administrators;

-- links
CREATE TABLE links_new (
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

INSERT INTO links_new (id, section_id, label, url, description, position, version, updated_by,
  updated_at, removed_at)
SELECT
  (SELECT new FROM ids_links WHERE old = t.id),
  (SELECT new FROM ids_sections WHERE old = t.section_id),
  t.label,
  t.url,
  t.description,
  t.position,
  t.version,
  t.updated_by,
  t.updated_at,
  t.removed_at
FROM links AS t
ORDER BY t.id;
DROP TABLE links;
ALTER TABLE links_new RENAME TO links;
CREATE INDEX links_section_position ON links (section_id, position);
CREATE INDEX links_updated_by ON links (updated_by);

-- guides
CREATE TABLE guides_new (
  id TEXT PRIMARY KEY NOT NULL,
  key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  section_id TEXT REFERENCES sections (id),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

INSERT INTO guides_new (id, key, title, body, section_id, version, created_at, updated_by,
  updated_at)
SELECT
  (SELECT new FROM ids_guides WHERE old = t.id),
  t.key,
  t.title,
  t.body,
  (SELECT new FROM ids_sections WHERE old = t.section_id),
  t.version,
  t.created_at,
  t.updated_by,
  t.updated_at
FROM guides AS t
ORDER BY t.id;
DROP TABLE guides;
ALTER TABLE guides_new RENAME TO guides;
CREATE INDEX guides_section ON guides (section_id);
CREATE INDEX guides_updated_by ON guides (updated_by);

-- guide_events
CREATE TABLE guide_events_new (
  id TEXT PRIMARY KEY NOT NULL,
  guide_id TEXT NOT NULL REFERENCES guides (id) ON DELETE CASCADE,
  kind TEXT NOT NULL
    CHECK (kind IN ('created', 'imported', 'edited', 'shared', 'unshared', 'moved')),
  actor_email TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

INSERT INTO guide_events_new (id, guide_id, kind, actor_email, at)
SELECT
  (SELECT new FROM ids_guide_events WHERE old = t.id),
  (SELECT new FROM ids_guides WHERE old = t.guide_id),
  t.kind,
  t.actor_email,
  t.at
FROM guide_events AS t
ORDER BY t.id;
DROP TABLE guide_events;
ALTER TABLE guide_events_new RENAME TO guide_events;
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
