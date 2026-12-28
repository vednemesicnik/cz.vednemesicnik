ALTER TABLE settings DROP COLUMN signing_account_id;

ALTER TABLE settings ADD COLUMN signature_key TEXT;
ALTER TABLE settings ADD COLUMN signature_file_name TEXT;

ALTER TABLE accounts DROP COLUMN signature_key;
ALTER TABLE accounts DROP COLUMN signature_file_name;
