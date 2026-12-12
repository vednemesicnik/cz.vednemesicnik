-- data-table/transaction: none
--
-- A visitor's vote through the open link (#1375, `security.md` § The open link): the vote waits
-- in `pending_votes` until the link of the confirmation e-mail is opened, the e-mail is one more
-- kind of notice, and the form's limit per client IP joins `limit_events`.
--
-- `notices` gains the kind `vote-confirmation`, which goes to an address that is nobody's
-- invitee yet, so its `invitee_id` may be empty. SQLite cannot widen a `CHECK` nor drop a
-- `NOT NULL` in place, so the table is rebuilt (`apps/publikace/docs/migrations.md` § Rebuilding
-- a table): the runner's transaction is off because `PRAGMA foreign_keys` changes nothing inside
-- one, and the script keeps its own. `limit_events` is dropped and made again with the new kind:
-- its rows count for an hour and are not copied.
--
-- Instants are UTC as ISO 8601 text with milliseconds, as in the first migration.

PRAGMA foreign_keys = OFF;

BEGIN;

-- A vote sent through the open link's form (`17c`) and not yet confirmed. Nobody sees it: only
-- opening the link of its e-mail (`17f`) makes it a vote. `email` is lower-cased, `name` trimmed
-- and NFC, `choices` the JSON `{"<slot id>": "yes" | "maybe" | "no"}`. `token_hash` is the
-- SHA-256 of the confirmation link's token, as `guest_links` keeps it, and becomes that guest's
-- link on confirmation. A new send for the same meeting and address sets `replaced_at` on the
-- one before, whose link then opens nothing; `confirmed_at` is set once, and the row never
-- writes again. A row counts only while its open link holds and the meeting is voting.
CREATE TABLE pending_votes (
  id INTEGER PRIMARY KEY,
  open_link_id INTEGER NOT NULL REFERENCES open_links (id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  choices TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  replaced_at TEXT,
  confirmed_at TEXT
) STRICT;

-- Counts the e-mails sent to one address in the last minutes (the limit per address).
CREATE INDEX pending_votes_email ON pending_votes (email, created_at);
CREATE INDEX pending_votes_open_link_id ON pending_votes (open_link_id);

-- The notices, rebuilt with the new kind. A `vote-confirmation` goes to the address a visitor
-- typed and names no invitee; every other kind names one.
CREATE TABLE notices_new (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  invitee_id INTEGER REFERENCES invitees (id) ON DELETE CASCADE,
  organiser_email TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (
    kind IN (
      'invitation',
      'reminder',
      'link-again',
      'cancellation',
      'dates-changed',
      'vote-confirmation'
    )
  ),
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL,
  CHECK (kind = 'vote-confirmation' OR invitee_id IS NOT NULL)
) STRICT;

INSERT INTO notices_new (id, meeting_key, invitee_id, organiser_email, kind, status, created_at)
SELECT id, meeting_key, invitee_id, organiser_email, kind, status, created_at FROM notices;

DROP TABLE notices;
ALTER TABLE notices_new RENAME TO notices;

-- Counts the e-mails sent on an organiser's behalf since the start of a Prague day, and a
-- meeting's confirmations of the day.
CREATE INDEX notices_organiser_created_at ON notices (organiser_email, created_at);
CREATE INDEX notices_meeting_key ON notices (meeting_key);

-- The counters, with `open-client`: the open link's form per client IP.
DROP TABLE limit_events;

CREATE TABLE limit_events (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('link-address', 'link-client', 'open-client')),
  key TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);

COMMIT;

PRAGMA foreign_keys = ON;
