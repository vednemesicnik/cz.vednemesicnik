/*
 * The signature stops being stored in the database and becomes a key into `db/blobs/`.
 *
 * Plain `ALTER TABLE`, no `IF NOT EXISTS`: the journal says whether this has run, so a
 * second attempt should fail loudly rather than be quietly absorbed. Only the initial
 * migration is written defensively, and only because it has to land on files written
 * before the journal existed.
 *
 * ## Why the old column is dropped rather than backfilled
 *
 * A data migration was written for this and then thrown away, because the data does not
 * exist: at the time of writing, `settings.signature_data_url` is NULL and the single
 * row in `issuing_parties` has none either. Nothing has ever been uploaded. Moving zero
 * rows through a decode-and-refile step would have been machinery with nothing to carry.
 *
 * The consequence is worth stating plainly: restore a backup taken before this migration
 * that *does* hold a signature, and the image is gone — the column it lived in no longer
 * exists. The fix is to upload the PNG again in Nastavení, which takes about as long as
 * reading this paragraph. That is an acceptable trade for one file; it would not have
 * been for an invoice.
 *
 * ## Why no issuing_parties row needs rehashing
 *
 * `hashIssuer` used to hash the data URI and now hashes the key, which would change the
 * address of every party carrying a signature — and `invoices.issuer_hash` points at it.
 * With every signature null, both versions hash the same `null` in the same position, so
 * every existing hash is unchanged and no invoice loses its issuer. The recipe is pinned
 * from here on by "the address an issued invoice files its issuer under", so the next
 * change to it has to be a deliberate one.
 */

ALTER TABLE settings ADD COLUMN signature_key TEXT;
ALTER TABLE settings DROP COLUMN signature_data_url;

ALTER TABLE issuing_parties ADD COLUMN signature_key TEXT;
ALTER TABLE issuing_parties DROP COLUMN signature_data_url;
