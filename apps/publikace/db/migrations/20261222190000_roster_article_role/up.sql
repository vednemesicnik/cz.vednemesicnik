-- The role filled in when somebody who sent an article is added from the proposals (#1706). The mark
-- stands on the role and not on its name, so that renaming the role keeps it. One role at most has
-- it, and none when that role was removed.
ALTER TABLE roster_roles ADD COLUMN is_preselected_for_articles INTEGER NOT NULL DEFAULT 0
  CHECK (is_preselected_for_articles IN (0, 1));

CREATE UNIQUE INDEX roster_roles_is_preselected_for_articles ON roster_roles (is_preselected_for_articles)
  WHERE is_preselected_for_articles = 1;

-- Until now it was found by this name.
UPDATE roster_roles SET is_preselected_for_articles = 1 WHERE name = 'Redaktorka/redaktor';
