/*
 * Back to a signature column the database holds itself.
 *
 * The column comes back empty, and it cannot come back any other way: what the forward
 * migration dropped were NULLs, and the bytes this schema knew nothing about are sitting
 * in `db/blobs/` under keys this schema has nowhere to put. A rollback therefore leaves
 * the app with no signature until one is uploaded again — the blobs are left alone
 * rather than deleted, so rolling forward again finds them where it left them.
 */

ALTER TABLE issuing_parties ADD COLUMN signature_data_url TEXT;
ALTER TABLE issuing_parties DROP COLUMN signature_key;

ALTER TABLE settings ADD COLUMN signature_data_url TEXT;
ALTER TABLE settings DROP COLUMN signature_key;
