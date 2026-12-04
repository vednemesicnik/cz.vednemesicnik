DROP TABLE request_outcomes;
DROP INDEX requests_form_key;
ALTER TABLE requests DROP COLUMN form_key_hash;
