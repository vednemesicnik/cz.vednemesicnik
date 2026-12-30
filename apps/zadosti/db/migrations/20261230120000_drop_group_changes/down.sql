-- Undoes `up.sql`: `group_changes` comes back with every change of a group the record holds, those
-- written since included, so `down.sql` of `20261230090000_settings_changes` finds nothing left to
-- copy. Any other change, such as a connection of the app's account, stays in the record alone.

CREATE TABLE group_changes (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL,
  old_group TEXT,
  new_group TEXT,
  person_id TEXT NOT NULL REFERENCES people (id),
  at TEXT NOT NULL,
  CHECK (old_group IS NOT new_group)
) STRICT;

INSERT INTO group_changes (id, at, person_id, kind, old_group, new_group)
SELECT id, at, person_id, substr(field, 1, length(field) - length('-group')), old_value, new_value
FROM settings_changes
WHERE field LIKE '%-group'
ORDER BY rowid;
