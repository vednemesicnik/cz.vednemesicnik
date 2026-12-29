/*
 * The signature belongs to the person who issues, so it hangs off `accounts` and there is
 * no organisation-wide one to fall back to. An account with nothing uploaded issues
 * documents with no signature, which is what every document this app has written so far
 * looks like.
 *
 * No data migration: `settings.signature_key` is NULL and `db/blobs/` is empty, so there is
 * no image to hand to anybody. Nothing records which account uploaded one either, so had
 * there been a value it would have been copied onto nobody and re-uploaded on Váš účet.
 *
 * The bytes themselves do not move. They are keyed by their own sha256 in `db/blobs/`, and
 * only the row pointing at them changes — see `docs/signature.md`.
 */
ALTER TABLE accounts ADD COLUMN signature_file_name TEXT;
ALTER TABLE accounts ADD COLUMN signature_key TEXT;

ALTER TABLE settings DROP COLUMN signature_file_name;
ALTER TABLE settings DROP COLUMN signature_key;

/*
 * Za spolek podepisuje — the account the scheduler issues under at four in the morning,
 * when there is nobody signed in to be the issuer.
 *
 * Nullable, because there is a state before anybody has been named and the app has to
 * survive it: the tick issues anyway rather than holding up money for a picture.
 *
 * `ON DELETE SET NULL` because an account row is deleted in exactly one case —
 * `upsertGoogleAccount` drops the record left behind when a Workspace address is reassigned
 * to a new person — and `foreign_keys` is on, so a plain reference would refuse that sign-in
 * instead. The appointment is vacated and Nastavení names somebody again; documents already
 * issued keep their own copy of everything and are untouched.
 */
ALTER TABLE settings ADD COLUMN signing_account_id TEXT REFERENCES accounts (id) ON DELETE SET NULL;
