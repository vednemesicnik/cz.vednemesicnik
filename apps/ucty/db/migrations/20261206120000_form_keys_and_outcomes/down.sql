DROP TABLE request_outcomes;
ALTER TABLE codes DROP COLUMN send_failed_at;
DROP INDEX requests_form_key;
ALTER TABLE requests DROP COLUMN form_key_hash;
