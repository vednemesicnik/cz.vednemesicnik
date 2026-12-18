-- The two tables again, empty, as the CUID migration (`20261220120000_cuid_row_ids`) left them.
CREATE TABLE guides (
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

CREATE INDEX guides_section ON guides (section_id);
CREATE INDEX guides_updated_by ON guides (updated_by);

CREATE TABLE guide_events (
  id TEXT PRIMARY KEY NOT NULL,
  guide_id TEXT NOT NULL REFERENCES guides (id) ON DELETE CASCADE,
  kind TEXT NOT NULL
    CHECK (kind IN ('created', 'imported', 'edited', 'shared', 'unshared', 'moved')),
  actor_email TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

CREATE INDEX guide_events_guide ON guide_events (guide_id, at);
CREATE INDEX guide_events_actor ON guide_events (actor_email);
CREATE INDEX guide_events_at ON guide_events (at);
