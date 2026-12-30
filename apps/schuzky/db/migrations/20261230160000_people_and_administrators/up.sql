-- The people who signed in and the administrators stand in the tables every Remix app of the
-- repository has, in the shapes the server kit's `sign-in/people.server.ts` and
-- `sign-in/administrators.server.ts` read (#2074). Whom a meeting invites, guests included, stands in
-- `invited_people`, with the name the meeting shows: a guest never signs in, so a row of `people` is
-- none of theirs, and what is kept for good about people of the association never reaches one.
--
-- An account keeps the ID it had in `users`, in both tables. The accounts that never signed in are in
-- `administrators` alone. One of them that does not administer any more has nothing left to say, so it
-- goes, as the nightly sweep would have it.
--
-- `first_seen_at` is when the account's row was made, which only the sweep reads. Who added an
-- administrator is not known of those already here.

-- SQLite rewrites the reference of `invitees` with the name.
ALTER TABLE people RENAME TO invited_people;

CREATE TABLE people (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  first_seen_at TEXT NOT NULL
) STRICT;

INSERT INTO people (rowid, id, email, display_name, first_seen_at)
SELECT rowid, id, email, display_name, added_at
FROM users
WHERE last_signed_in_at IS NOT NULL
ORDER BY rowid;

-- A meeting shows its organiser by the name Google gave, which stood in `users` alone. The sweep takes
-- the row of `people` a week after a sign-in, so the name goes to where the meeting keeps it. An
-- account Google gave no name of has its address there.
UPDATE invited_people
SET name = people.display_name
FROM people
WHERE people.email = invited_people.email
  AND invited_people.kind = 'domain'
  AND people.display_name NOT IN ('', people.email);

CREATE TABLE administrators (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  added_by TEXT,
  added_at TEXT NOT NULL
) STRICT;

INSERT INTO administrators (id, email, added_by, added_at)
SELECT id, email, NULL, admin_since
FROM users
WHERE admin_since IS NOT NULL
ORDER BY admin_since, rowid;

DROP TABLE users;
