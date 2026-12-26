-- Who signed in, who administers, the sign-ins themselves and the boards (#1845).

-- Everybody who signed in, with the name Google gave at the latest sign-in. What a person makes
-- names them by `id`, so no address reaches a URL. Addresses are stored lower-cased.
CREATE TABLE people (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  first_seen_at TEXT NOT NULL
) STRICT;

-- The administrators, named accounts on AUTHORIZED_DOMAIN, by address, since one is named before
-- they first sign in. `added_by` is the address of who added them, `NULL` for the first, who comes
-- from INITIAL_ADMIN_EMAIL.
CREATE TABLE administrators (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  added_by TEXT,
  added_at TEXT NOT NULL
) STRICT;

-- One row per browser session, in the shape every Remix app of the repository shares
-- (`@vednemesicnik/server-kit/sign-in/session-storage.server.ts`). `email` is the signed-in
-- person's, empty for the session the sign-in page holds before anybody signs in. `expires_at` is
-- set once, when the row is written: a sign-in lasts seven days from the moment it happened.
CREATE TABLE sessions (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
) STRICT;

CREATE INDEX sessions_email ON sessions (email);
CREATE INDEX sessions_expires_at ON sessions (expires_at);

-- The boards, each the tasks of one Google group. `key` stands in the address of every task, so it
-- never changes and stays taken after the board is closed. `next_number` is the number the next
-- task gets; a number is never used twice. `closed_at` set makes the board read only for good.
CREATE TABLE boards (
  id TEXT PRIMARY KEY NOT NULL,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  group_email TEXT NOT NULL,
  next_number INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL REFERENCES people (id),
  created_at TEXT NOT NULL,
  closed_at TEXT
) STRICT;

CREATE INDEX boards_created_by ON boards (created_by);

-- A name and a group belong to one open board at most; a closed one leaves both free.
CREATE UNIQUE INDEX boards_open_name ON boards (name) WHERE closed_at IS NULL;
CREATE UNIQUE INDEX boards_open_group ON boards (group_email) WHERE closed_at IS NULL;
