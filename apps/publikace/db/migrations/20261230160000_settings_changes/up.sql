-- Who changed what in Settings, and the people it names (#2048).

-- Everybody who signed in, one row for each address, in the shape every Remix app of the repository
-- shares (`@vednemesicnik/server-kit/sign-in/people.server.ts`). `display_name` is the name Google or
-- the membership service gave at the latest sign-in, and the only place the app reads the name of a
-- named account from. The rows give nobody a right.
CREATE TABLE people (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  first_seen_at TEXT NOT NULL
) STRICT;

-- Every change in Settings, one row for each field, in the shape every Remix app of the repository
-- shares (`@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts`). Kept for good:
-- who had access when, and who gave it to them. `field` is `access-account`, `access-group`,
-- `administrator`, `proofreaders` or `app-account`, and each value is an address.
CREATE TABLE settings_changes (
  id TEXT PRIMARY KEY NOT NULL,
  at TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES people (id),
  field TEXT NOT NULL CHECK (field <> ''),
  old_value TEXT,
  new_value TEXT,
  CHECK (old_value IS NOT new_value)
) STRICT;

-- The people known already: the named accounts that signed in, by the name kept beside them, and
-- whoever is signed in now, by the name in their session, so that a session from before this
-- migration can change Settings. SQLite cannot make a CUID, so they get one of the same shape: `c`
-- and 23 random hex digits, which `isRowId()` accepts. `first_seen_at` is the nearest time known; the
-- sweep of people alone reads it. A name that is only the address again is none.
INSERT INTO people (id, email, display_name, first_seen_at)
SELECT 'c' || substr(lower(hex(randomblob(12))), 1, 23), a.email, nullif(a.display_name, a.email), a.added_at
FROM access_accounts AS a
WHERE a.display_name IS NOT NULL
ORDER BY a.rowid;

-- `max()` makes SQLite take `data` from the person's latest session. One that does not read as JSON
-- leaves its person without a name, since an error here would keep the app from starting.
INSERT INTO people (id, email, display_name, first_seen_at)
SELECT
  'c' || substr(lower(hex(randomblob(12))), 1, 23),
  latest.email,
  nullif(
    CASE
      WHEN json_valid(latest.data) AND json_type(latest.data, '$[0].editor.displayName') = 'text'
      THEN json_extract(latest.data, '$[0].editor.displayName')
    END,
    latest.email
  ),
  latest.created_at
FROM (
  SELECT s.email, s.data, max(s.created_at) AS created_at
  FROM sessions AS s
  WHERE s.email IS NOT NULL
  GROUP BY s.email
) AS latest
WHERE NOT EXISTS (SELECT 1 FROM people AS p WHERE p.email = latest.email);
