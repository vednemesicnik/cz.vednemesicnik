-- The links of the sections and of Pro všechny (#1501, `15a`–`15d`).
--
-- `section_id` is `NULL` for a link for everybody (Pro všechny is no row). `position` orders the
-- live links of one section; a move rewrites it for those rows alone. `version` is raised by
-- every edit and removal, and a form sends the one it was drawn with, so a change made meanwhile
-- is refused. `removed_at` is set by Odebrat and cleared by Vrátit; the nightly retention deletes
-- the rows removed before the day began. `updated_by` is an address, as the people table keys
-- them; the people sweep keeps a person a link names.
--
-- A section that still has a live link cannot be removed; one that is removed takes the removed
-- rows waiting for the night with it.
CREATE TABLE links (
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

CREATE INDEX links_section_position ON links (section_id, position);
CREATE INDEX links_updated_by ON links (updated_by);
