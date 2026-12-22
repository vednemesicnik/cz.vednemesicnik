-- The newsroom roster (#1589): everybody who works or worked with the newsroom, kept by the
-- editors-in-chief. A person who stops is marked as outside the newsroom and stays.
--
-- `id` is the person's identity for the web too, which keeps its own author under it.

-- `joined_on` and `left_on` are days (`2026-12-21`). `joined_on` is typed in and missing where
-- nobody knows it; `left_on` is the day the app marked the person as outside, cleared once they
-- come back, and missing for whoever the import brought in as outside. `changed_at` tells an edit
-- that somebody else changed the row meanwhile. `changed_by_email` and `changed_by_name` are emptied
-- when that person is erased.
CREATE TABLE roster_people (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  is_in_newsroom INTEGER NOT NULL CHECK (is_in_newsroom IN (0, 1)),
  joined_on TEXT,
  left_on TEXT,
  changed_at TEXT NOT NULL,
  changed_by_email TEXT,
  changed_by_name TEXT,
  CHECK (is_in_newsroom = 0 OR left_on IS NULL),
  CHECK (changed_by_email IS NOT NULL OR changed_by_name IS NULL)
) STRICT;

-- A person's addresses, lower-cased, in the order typed. Two people may share one.
CREATE TABLE roster_emails (
  person_id TEXT NOT NULL REFERENCES roster_people (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  email TEXT NOT NULL,
  PRIMARY KEY (person_id, position),
  UNIQUE (person_id, email)
) STRICT;

-- The roles in the order the web shows them, from the sheet's list `Role`: `name` is one person's
-- role, `web_label` the heading on the web.
CREATE TABLE roster_roles (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE,
  web_label TEXT NOT NULL,
  position INTEGER NOT NULL
) STRICT;

CREATE TABLE roster_person_roles (
  person_id TEXT NOT NULL REFERENCES roster_people (id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES roster_roles (id),
  PRIMARY KEY (person_id, role_id)
) STRICT;

CREATE INDEX roster_person_roles_role_id ON roster_person_roles (role_id);

-- People erased on their request: the `id` they had on the roster and nothing about them, so the
-- web can tell an erasure from a row lost by accident.
CREATE TABLE roster_removals (
  id TEXT PRIMARY KEY NOT NULL,
  removed_at TEXT NOT NULL
) STRICT;
