-- The guides and their history (#1502, `12a`–`13e`).
--
-- `section_id` is `NULL` for a shared guide (decision 10): Pro všechny is no row, and a guide for
-- everybody signed in that is not also shared does not exist. A section that still holds a guide
-- cannot be removed, so the reference has no action. `key` is set when the guide is created and
-- never changed, since it is in the addresses sent out; a deleted guide frees it. `body` is the
-- Markdown as written, rendered on every read. `version` is raised by every save, and a form sends
-- the one it was drawn with, so a save made meanwhile is never overwritten (decision 12).
-- `updated_by` is an address, as the people table keys them; the people sweep keeps a person a
-- guide names.
CREATE TABLE guides (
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

CREATE INDEX guides_section ON guides (section_id);
CREATE INDEX guides_updated_by ON guides (updated_by);

-- Who changed a guide, when and how, never its text (decision 17): `created`, `imported`,
-- `edited`, `shared`, `unshared` or `moved`. Deleting the guide deletes its events (decision 13);
-- the nightly retention deletes those older than three years.
CREATE TABLE guide_events (
  id INTEGER PRIMARY KEY,
  guide_id INTEGER NOT NULL REFERENCES guides (id) ON DELETE CASCADE,
  kind TEXT NOT NULL
    CHECK (kind IN ('created', 'imported', 'edited', 'shared', 'unshared', 'moved')),
  actor_email TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

CREATE INDEX guide_events_guide ON guide_events (guide_id, at);
CREATE INDEX guide_events_actor ON guide_events (actor_email);
CREATE INDEX guide_events_at ON guide_events (at);
