-- The SHA-256 of the Doc's content without suggestions as it was when the version was marked
-- (`app/domain/doc-content.ts`), never the content itself. Drive makes a revision for a suggestion
-- too, so a revision is an edit only when the content differs from this (#1772).
--
-- NULL for a version marked before this column, and for a Doc whose content Google does not describe
-- whole or that was edited while its PDF was made: there every revision counts as an edit.
ALTER TABLE final_versions ADD COLUMN doc_content_hash TEXT;
