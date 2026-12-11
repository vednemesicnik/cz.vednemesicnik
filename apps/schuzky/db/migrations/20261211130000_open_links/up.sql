-- The open link (#1371, `security.md` § The open link). Instants are UTC as ISO 8601 text with
-- milliseconds, as in the first migration.

-- A meeting's open link, `/m/{meeting}/o/{key}`. `key` is 32 random bytes as base64url, kept in
-- plain as Publikace's `links.key`, so the organiser can copy it again: the link is made to be
-- posted in chats. `revoked_at` is set when a new link replaces it or the organiser turns it off;
-- a revoked link never opens again.
CREATE TABLE open_links (
  id INTEGER PRIMARY KEY,
  meeting_key TEXT NOT NULL REFERENCES meetings (key) ON DELETE CASCADE,
  key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
) STRICT;

-- At most one link of a meeting holds at a time.
CREATE UNIQUE INDEX open_links_one_open ON open_links (meeting_key) WHERE revoked_at IS NULL;

-- How an invitee came: invited by the organiser, or through the open link (`17h`).
ALTER TABLE invitees ADD COLUMN arrived_via TEXT NOT NULL DEFAULT 'invitation'
  CHECK (arrived_via IN ('invitation', 'open-link'));
