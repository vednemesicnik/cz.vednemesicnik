-- Who may sign in, the sign-ins themselves and the one row of Settings (#1177).
--
-- Times are UTC instants as ISO 8601 text with milliseconds (`2026-12-01T08:12:00.000Z`), always
-- the same length, so comparing them as text orders them in time.

-- The administrators, always named accounts on AUTHORIZED_DOMAIN, never a group (`20f`). The
-- address is stored lower-cased. The name comes from Google at the first sign-in, so one added
-- by hand has none until then. `added_by` is the address of who added them, empty for the first
-- administrator, who comes from INITIAL_ADMIN_EMAIL. A removed administrator keeps the row with
-- `removed_at`, because a decision on a request names who made it.
CREATE TABLE administrators (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  added_by TEXT,
  added_at TEXT NOT NULL,
  removed_at TEXT
) STRICT;

CREATE UNIQUE INDEX administrators_listed_email ON administrators (email) WHERE removed_at IS NULL;

-- One row per browser session, in the shape every Remix app of the repository shares
-- (`@vednemesicnik/server-kit/sign-in/session-storage.server.ts`). `email` is the signed-in
-- administrator's, empty for the session the sign-in page holds before anybody signs in.
-- `expires_at` is set once, when the row is written: a sign-in lasts seven days from the moment
-- it happened, whatever happens after.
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

-- Settings that change without a deploy: one row. `notice_email` is where a new request's notice
-- goes and the Reply-To of the e-mails to the applicant (product decision 6); empty means
-- `admin@` on AUTHORIZED_DOMAIN, which the app reads in its place.
CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  notice_email TEXT
) STRICT;

INSERT INTO settings (id, notice_email) VALUES (1, NULL);
