-- Undoes `up.sql`.

ALTER TABLE recurrence_plans DROP COLUMN waiting_since;

ALTER TABLE invoice_events DROP COLUMN signer_standing;
ALTER TABLE invoice_events DROP COLUMN signer_name;
