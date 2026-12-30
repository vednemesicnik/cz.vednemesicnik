-- Every change in Settings, one row for each field, in the shape every Remix app of the repository
-- shares (`@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts`). Kept for good:
-- which calendar the meetings went to and which group could create them when is read long after.
-- `field` is one of `app/domain/settings-fields.ts`; a calendar's value is its ID and its name in JSON.
CREATE TABLE settings_changes (
  id TEXT PRIMARY KEY NOT NULL,
  at TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people (id),
  field TEXT NOT NULL CHECK (field <> ''),
  old_value TEXT,
  new_value TEXT,
  CHECK (old_value IS NOT new_value)
) STRICT;
