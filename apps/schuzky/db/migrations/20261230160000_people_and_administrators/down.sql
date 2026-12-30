-- Undoes `up.sql`. An account is one row of `users` again, with the ID it signed in under. The last
-- sign-in gets the only time there is of one, the first, which tells an account that signed in from one
-- that never did. Who added an administrator is lost, and the names `up.sql` gave whom the meetings
-- invite stay: they are the ones Google gave.

CREATE TABLE users (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  admin_since TEXT,
  added_at TEXT NOT NULL,
  last_signed_in_at TEXT
) STRICT;

INSERT INTO users (rowid, id, email, display_name, admin_since, added_at, last_signed_in_at)
SELECT p.rowid, p.id, p.email, p.display_name, a.added_at, p.first_seen_at, p.first_seen_at
FROM people AS p
LEFT JOIN administrators AS a ON a.email = p.email
ORDER BY p.rowid;

INSERT INTO users (id, email, admin_since, added_at)
SELECT a.id, a.email, a.added_at, a.added_at
FROM administrators AS a
WHERE NOT EXISTS (SELECT 1 FROM people AS p WHERE p.email = a.email)
ORDER BY a.added_at, a.rowid;

DROP TABLE administrators;
DROP TABLE people;

-- SQLite rewrites the reference of `invitees` with the name.
ALTER TABLE invited_people RENAME TO people;
