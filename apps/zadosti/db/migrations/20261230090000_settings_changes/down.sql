-- Undoes `up.sql`. The changes written since go back to `group_changes`, which kept the rest.

INSERT INTO group_changes (id, at, person_id, kind, old_group, new_group)
SELECT id, at, person_id, substr(field, 1, length(field) - length('-group')), old_value, new_value
FROM settings_changes
WHERE id NOT IN (SELECT id FROM group_changes)
ORDER BY rowid;

DROP TABLE settings_changes;
