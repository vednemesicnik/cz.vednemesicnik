-- Who administers the app and whose members work with its invoices.

-- The administrators of Settings, accounts on AUTHORIZED_DOMAIN and never a group, kept by the
-- server kit's `sign-in/administrators.server.ts`. By address and not by a person's row, since an
-- administrator is named before they first sign in. `added_by` is the address of who added them,
-- `NULL` for the first, who comes from INITIAL_ADMIN_EMAIL. The `id` names a row in an address, so
-- no e-mail address reaches a URL or the request log.
CREATE TABLE administrators (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  added_by TEXT,
  added_at TEXT NOT NULL
) STRICT;

-- The Google groups whose members work with invoices and customers, kept by the server kit's
-- `sign-in/listed-groups.server.ts`. `name` is what the membership service last called the group,
-- `NULL` while it has not said.
CREATE TABLE access_groups (
  id TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  added_at TEXT NOT NULL
) STRICT;
