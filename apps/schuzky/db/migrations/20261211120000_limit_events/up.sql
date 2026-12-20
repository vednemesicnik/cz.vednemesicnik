-- The counters of _Poslat odkaz znovu_ (#1352, `security.md` § Guests and their links), one row
-- per counted request, in the shape Žádosti's limits have (`@vednemesicnik/server-kit/limits.server.ts`):
-- `link-address` per meeting and typed address, `link-client` per client IP. `key` is an
-- HMAC-SHA-256 under a key derived from the session secret, as hex, so no typed address or IP is
-- kept here. A row older than an hour counts for nothing and goes at the next request.
CREATE TABLE limit_events (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('link-address', 'link-client')),
  key TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;

CREATE INDEX limit_events_lookup ON limit_events (kind, key, at);
