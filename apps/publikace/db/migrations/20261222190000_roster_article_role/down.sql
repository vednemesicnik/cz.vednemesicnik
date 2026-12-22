-- Undoes `up.sql`.

DROP INDEX roster_roles_is_preselected_for_articles;

ALTER TABLE roster_roles DROP COLUMN is_preselected_for_articles;
