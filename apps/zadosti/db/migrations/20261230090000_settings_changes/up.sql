-- Every change in Settings, one row for each field, in the shape every Remix app of the repository
-- shares (`@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts`). Kept for good:
-- who set which group when is the record of who could see a queue. `field` is `<kind>-group`.
CREATE TABLE settings_changes (
  id TEXT PRIMARY KEY NOT NULL,
  at TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people (id),
  field TEXT NOT NULL CHECK (field <> ''),
  old_value TEXT,
  new_value TEXT,
  CHECK (old_value IS NOT new_value)
) STRICT;

-- `group_changes` stays as it is, so that the release can be taken back; nothing reads it (#2029).
INSERT INTO settings_changes (id, at, person_id, field, old_value, new_value)
SELECT id, at, person_id, kind || '-group', old_group, new_group
FROM group_changes
ORDER BY rowid;
