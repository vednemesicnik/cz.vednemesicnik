/*
 * `DEFAULT 'default'` where the original column had no default: rolling back has to give
 * the rows already filed a value, and it is the only value any of them ever held.
 */
ALTER TABLE document_versions ADD COLUMN template TEXT NOT NULL DEFAULT 'default';
