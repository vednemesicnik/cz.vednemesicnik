-- The account the app calls Google's APIs as, schuzky.app@ (`16c`, #1440).
--
-- At most one row. No row: the account was never connected. `disconnected_at` set: Google stopped
-- accepting the token, and it stays so until somebody connects the account again.
-- `refresh_token` is AES-256-GCM ciphertext under `TOKEN_KEY`, never the token itself, so a copy
-- of the database carries no live credential to the calendars and the directory. `connected_by`
-- is the address of the administrator who connected it.
CREATE TABLE app_account (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  email TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  connected_at TEXT NOT NULL,
  connected_by TEXT NOT NULL,
  disconnected_at TEXT
) STRICT;
