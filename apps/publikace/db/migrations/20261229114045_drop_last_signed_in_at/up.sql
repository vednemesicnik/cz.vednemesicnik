-- When a named account last signed in is a fact about a person that nothing reads or writes
-- (#1940). The times already stored go with the column, and the `-pre-migration` backup is the only
-- place that still has them.
ALTER TABLE access_accounts DROP COLUMN last_signed_in_at;
