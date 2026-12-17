-- Who signed in, who administers, the sign-ins themselves and the sections (#1500).
--
-- Times are UTC instants as ISO 8601 text with milliseconds (`2026-12-17T08:12:00.000Z`), always
-- the same length, so comparing them as text orders them in time. Addresses are stored
-- lower-cased.

-- Every account that signed in, with the name Google gave at the latest sign-in. Links, guides
-- and events name a person by the address; the name shown is read from here.
CREATE TABLE people (
  email TEXT PRIMARY KEY,
  display_name TEXT,
  last_seen_at TEXT NOT NULL
) STRICT;

-- The administrators, named accounts on AUTHORIZED_DOMAIN, never a group (`20a`). `added_by` is
-- the address of who added them, `NULL` for the first, who comes from INITIAL_ADMIN_EMAIL. The
-- `id` names a row in an address, so no e-mail address reaches a URL or the request log.
CREATE TABLE administrators (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  added_by TEXT,
  added_at TEXT NOT NULL
) STRICT;

-- One row per browser session, in the shape every Remix app of the repository shares
-- (`@vednemesicnik/server-kit/sign-in/session-storage.server.ts`). `email` is the signed-in
-- person's, empty for the session the sign-in page holds before anybody signs in. `expires_at` is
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

-- The sections of the overview, each opened by one Google group (`20a`, `20b`). The code holds
-- none: an administrator lists them, so a renamed group needs no deploy. `position` is the order
-- on the overview. `keeps_content` marks the one section whose members keep the guides and the
-- links (product decision 20); the partial index lets at most one row carry it.
CREATE TABLE sections (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  group_email TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL,
  keeps_content INTEGER NOT NULL DEFAULT 0 CHECK (keeps_content IN (0, 1)),
  created_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX sections_keeps_content ON sections (keeps_content) WHERE keeps_content = 1;
