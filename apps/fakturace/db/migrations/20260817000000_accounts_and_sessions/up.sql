/*
 * A row per person, the Google identity that reaches it, and the sign-ins it holds.
 *
 * An account is not a permission. `createAllowlistAuthorization` and
 * `createAppsScriptAuthorization` stay the only judges of who gets in, and a refused
 * sign-in writes nothing here — this is somewhere to put what belongs to a person
 * rather than to the association, starting with a signature and a gendered *Vystavil*.
 */
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  display_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  last_seen_at TEXT NOT NULL
) STRICT;

/*
 * `email` is unique, but this pair is the key that survives.
 *
 * Google's `sub` is stable across a change of address; the e-mail is not. An editor
 * renamed in Workspace therefore keeps their account — and their signature — instead
 * of silently starting a second one. `provider` is a column rather than a constant
 * because the table would otherwise have to be rebuilt to say what it already means;
 * there is exactly one provider today and no plan for a second.
 */
CREATE TABLE account_connections (
  provider TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (provider, provider_id)
) STRICT;

CREATE INDEX account_connections_by_account ON account_connections (account_id);

/*
 * The sessions the framework keeps, as rows — which is what makes a sign-in revocable
 * at all: one that cannot be enumerated cannot be ended.
 *
 * `account_id` is nullable and that is not an oversight. `csrf()` runs after `session()`
 * and reads its token out of the store, so the sign-in page has a session before anybody
 * has signed in; anonymous rows are the normal case.
 *
 * `data` is the whole session bag as JSON, not a column per key. The store's contract is
 * two methods over an opaque object, and splitting it would put the framework's business
 * into this schema for no reader's benefit. The five columns beside it are the ones the
 * app itself asks questions of: when it expires, when it was last used, and what a person
 * would recognise their own laptop by.
 *
 * `ip` is stored so that a sign-in can be traced afterwards and is **deliberately never
 * drawn** — in one office every device shares an address, so it would fail to tell them
 * apart in exactly the case where there is more than one, and on a screen a person reads
 * about themselves it is surveillance rather than help (`Nastavení 9a`).
 *
 * Here rather than in a database of its own because `account_id` is a foreign key and
 * SQLite cannot point one across databases. The cost is that the nightly Drive snapshot
 * carries live sessions, so a restore resurrects them — which is why rows past
 * `expires_at` are swept when the store is built rather than only when one is read.
 */
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  account_id TEXT REFERENCES accounts (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  data TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip TEXT,
  last_seen_at TEXT NOT NULL,
  user_agent TEXT
) STRICT;

CREATE INDEX sessions_by_account ON sessions (account_id);
CREATE INDEX sessions_by_expiry ON sessions (expires_at);
