/*
 * What the filed PDF is, beside where it is.
 *
 * The row already says where the file lives and what it hashed to, and nothing about the
 * file as an object. Both of the missing facts are decided on the far side: the name is
 * assembled by `SCRIPT__Drive__Invoice_Pdf` out of the number and the version, and the
 * bytes never pass through the app at all — it posts HTML and gets identifiers back. So
 * they are recorded from what `render` answers rather than worked out here, and a copy of
 * the far side's naming rule is exactly what is being avoided.
 *
 * `size_bytes` counts the same bytes `sha256` covers, which is what lets a fetched file be
 * checked against the one that was filed rather than merely against itself.
 *
 * Nullable, and not backfilled. Versions filed before today have a name and a size on
 * Drive, but learning them means fetching every PDF back to ask — a lot of round trips to
 * answer a question about the past. Null says the true thing instead: this was not
 * recorded when that document was filed. A reader therefore needs an answer for "not
 * recorded", and that is a state, not an edge case to hide.
 */
ALTER TABLE document_versions ADD COLUMN file_name TEXT;
ALTER TABLE document_versions ADD COLUMN size_bytes INTEGER;
