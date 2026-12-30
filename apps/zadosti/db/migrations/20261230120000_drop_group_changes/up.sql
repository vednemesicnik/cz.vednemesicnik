-- The changes of groups stand in `settings_changes`, which every reader and writer uses (#2027), so
-- their own table goes. Nothing the record lacks goes with it: a change missing there is copied
-- first, and one that stands there under the same ID with other values is refused by the primary key,
-- which leaves both tables as they were.
INSERT INTO settings_changes (id, at, person_id, field, old_value, new_value)
SELECT g.id, g.at, g.person_id, g.kind || '-group', g.old_group, g.new_group
FROM group_changes AS g
WHERE NOT EXISTS (
  SELECT 1
  FROM settings_changes AS s
  WHERE s.id = g.id
    AND s.at = g.at
    AND s.person_id = g.person_id
    AND s.field = g.kind || '-group'
    AND s.old_value IS g.old_group
    AND s.new_value IS g.new_group
)
ORDER BY g.rowid;

DROP TABLE group_changes;
