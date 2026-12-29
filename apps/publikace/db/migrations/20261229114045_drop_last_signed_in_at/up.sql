-- When a named account last signed in is a fact about a person that nothing reads or writes
-- (#1940). The times already stored go with the column. Only the backups still have them, until
-- they are pruned (`docs/_manual-database-backup.md` § Automated backups).
ALTER TABLE access_accounts DROP COLUMN last_signed_in_at;
