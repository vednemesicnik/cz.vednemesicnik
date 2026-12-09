-- Who signed in, who administers, the sign-ins themselves and the organiser groups (#1299).
--
-- Times are UTC instants as ISO 8601 text with milliseconds (`2026-12-09T08:12:00.000Z`), always
-- the same length, so comparing them as text orders them in time.

-- Every account on AUTHORIZED_DOMAIN that signed in, and every administrator, who may not have
-- signed in yet. The address is stored lower-cased. The name comes from Google at each sign-in, so
-- an administrator added by hand has none until then. `admin_since` is when the account last
-- became an administrator, `NULL` for one who is not: Správci are listed in that order, a new one
-- at the end (`16a`). Removing an administrator clears it and keeps the row: they can still sign
-- in and vote (`16b`), and the meetings they organise name them.
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  admin_since TEXT,
  added_at TEXT NOT NULL,
  last_signed_in_at TEXT
) STRICT;

-- One row per browser session, in the shape every Remix app of the repository shares
-- (`@vednemesicnik/server-kit/sign-in/session-storage.server.ts`). `email` is the signed-in
-- user's, empty for the session the sign-in page holds before anybody signs in. `expires_at` is
-- set once, when the row is written: a sign-in lasts seven days from the moment it happened.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  email TEXT,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
) STRICT;

CREATE INDEX sessions_email ON sessions (email);
CREATE INDEX sessions_expires_at ON sessions (expires_at);

-- The Google groups whose members may create meetings (`16a`). The code holds none: an
-- administrator lists them. `name` is the group's name in Google Workspace as the membership
-- service last gave it, empty while it has not named the group.
CREATE TABLE organiser_groups (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  added_at TEXT NOT NULL
) STRICT;
