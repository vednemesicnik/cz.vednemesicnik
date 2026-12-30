-- Every change in Settings, one row for each field, in the shape every Remix app of the repository
-- shares (`@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts`). Kept for good:
-- which group a board had when is the record of who could see it, also after the board is deleted.
-- `field` is `<the board's id>-name`, `<the board's id>-group` or `administrator`.
CREATE TABLE settings_changes (
  id TEXT PRIMARY KEY NOT NULL,
  at TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people (id),
  field TEXT NOT NULL CHECK (field <> ''),
  old_value TEXT,
  new_value TEXT,
  CHECK (old_value IS NOT new_value)
) STRICT;
