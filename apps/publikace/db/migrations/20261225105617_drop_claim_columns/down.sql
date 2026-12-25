-- data-table/transaction: none
--
-- Undoes `up.sql`. The claims come back empty, as nobody holds one. Only a clause a run took to
-- send gets a `claim_key` again, because the old table wants one beside `first_claimed_at`: its own
-- `clause_key`, which is unique and never read as a claim.

PRAGMA foreign_keys = OFF;

BEGIN;

DROP TRIGGER record_author_inserted;
DROP TRIGGER record_author_changed;
DROP TRIGGER record_final_version_inserted;
DROP TRIGGER record_final_version_changed;
DROP TRIGGER record_clause_inserted;
DROP TRIGGER record_clause_changed;
DROP TRIGGER record_clause_answered;
DROP TRIGGER record_link_inserted;
DROP TRIGGER record_link_revoked;
DROP TRIGGER record_batch;
DROP TRIGGER record_batch_answered;
DROP TRIGGER record_artwork;
DROP TRIGGER record_issue_evidence;
DROP TRIGGER record_issue_registry;
DROP TRIGGER record_author_deleted;
DROP TRIGGER record_article;
DROP TRIGGER record_group;

-- article_clauses
CREATE TABLE article_clauses_old (
  id TEXT PRIMARY KEY NOT NULL,
  final_version_id TEXT NOT NULL REFERENCES final_versions (id) ON DELETE CASCADE,
  article_id TEXT NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  author_name TEXT NOT NULL,
  author_email TEXT NOT NULL,
  signature TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'failed')),
  clause_key TEXT NOT NULL UNIQUE,
  claim_key TEXT,
  claimed_at TEXT CHECK (claimed_at IS NULL OR claim_key IS NOT NULL),
  first_claimed_at TEXT CHECK (first_claimed_at IS NULL OR claim_key IS NOT NULL),
  sent_at TEXT CHECK (sent_at IS NULL OR state = 'sent'),
  error TEXT CHECK (error IS NULL OR state = 'failed'),
  reply_thread_id TEXT,
  reply_message_id TEXT,
  reply_received_at TEXT,
  reply_text TEXT,
  is_exact_consent INTEGER NOT NULL DEFAULT 0 CHECK (is_exact_consent IN (0, 1)),
  checked_at TEXT,
  consent_verified_at TEXT,
  consent_verified_by_email TEXT
    CHECK ((consent_verified_at IS NULL) = (consent_verified_by_email IS NULL)),
  consent_verified_by_name TEXT,
  approved_at TEXT,
  consent_file_id TEXT CHECK ((approved_at IS NULL) = (consent_file_id IS NULL)),
  archive_failed_at TEXT,
  archive_error TEXT,
  send_attempt INTEGER NOT NULL DEFAULT 1 CHECK (send_attempt >= 1),
  replaces_clause_id TEXT REFERENCES article_clauses (id),
  answered_message_id TEXT CHECK (answered_message_id <> ''),
  answered_at TEXT CHECK ((answered_message_id IS NULL) = (answered_at IS NULL)),
  UNIQUE (final_version_id, position)
) STRICT;

INSERT INTO article_clauses_old (rowid, id, final_version_id, article_id, position, author_name, author_email, signature, state, clause_key, claim_key, first_claimed_at, sent_at, error, reply_thread_id, reply_message_id, reply_received_at, reply_text, is_exact_consent, checked_at, consent_verified_at, consent_verified_by_email, consent_verified_by_name, approved_at, consent_file_id, archive_failed_at, archive_error, send_attempt, replaces_clause_id, answered_message_id, answered_at)
SELECT
  t.rowid,
  t.id,
  t.final_version_id,
  t.article_id,
  t.position,
  t.author_name,
  t.author_email,
  t.signature,
  t.state,
  t.clause_key,
  CASE WHEN t.first_claimed_at IS NOT NULL THEN t.clause_key END,
  t.first_claimed_at,
  t.sent_at,
  t.error,
  t.reply_thread_id,
  t.reply_message_id,
  t.reply_received_at,
  t.reply_text,
  t.is_exact_consent,
  t.checked_at,
  t.consent_verified_at,
  t.consent_verified_by_email,
  t.consent_verified_by_name,
  t.approved_at,
  t.consent_file_id,
  t.archive_failed_at,
  t.archive_error,
  t.send_attempt,
  t.replaces_clause_id,
  t.answered_message_id,
  t.answered_at
FROM article_clauses AS t
ORDER BY t.rowid;
DROP TABLE article_clauses;
ALTER TABLE article_clauses_old RENAME TO article_clauses;
CREATE INDEX article_clauses_by_article ON article_clauses (article_id);
CREATE INDEX article_clauses_by_claim ON article_clauses (claim_key);

-- print_handoffs
CREATE TABLE print_handoffs_old (
  issue_id TEXT PRIMARY KEY NOT NULL REFERENCES issues (id),
  sheet_id TEXT,
  claim_key TEXT,
  claimed_at TEXT CHECK (claimed_at IS NULL OR claim_key IS NOT NULL),
  filled_at TEXT
) STRICT;

INSERT INTO print_handoffs_old (rowid, issue_id, sheet_id, filled_at)
SELECT
  t.rowid,
  t.issue_id,
  t.sheet_id,
  t.filled_at
FROM print_handoffs AS t
ORDER BY t.rowid;
DROP TABLE print_handoffs;
ALTER TABLE print_handoffs_old RENAME TO print_handoffs;

-- artwork_batches
CREATE TABLE artwork_batches_old (
  id TEXT PRIMARY KEY NOT NULL,
  issue_id TEXT NOT NULL REFERENCES issues (id),
  article_id TEXT REFERENCES articles (id),
  group_id TEXT REFERENCES artwork_groups (id),
  link_id TEXT NOT NULL REFERENCES links (id),
  form_key TEXT NOT NULL UNIQUE,
  provider_name TEXT NOT NULL CHECK (provider_name <> ''),
  provider_email TEXT NOT NULL CHECK (provider_email <> ''),
  tag TEXT NOT NULL CHECK (length(tag) = 15),
  started_at TEXT NOT NULL,
  created_at TEXT,
  cleanup_at TEXT,
  mail_sent_at TEXT,
  mail_failed_at TEXT,
  mail_refused_at TEXT,
  discarded_at TEXT,
  reply_thread_id TEXT,
  reply_message_id TEXT,
  reply_received_at TEXT,
  reply_text TEXT,
  is_exact_consent INTEGER NOT NULL DEFAULT 0 CHECK (is_exact_consent IN (0, 1)),
  checked_at TEXT,
  claim_key TEXT,
  claimed_at TEXT,
  consent_verified_at TEXT,
  consent_verified_by_email TEXT
    CHECK ((consent_verified_at IS NULL) = (consent_verified_by_email IS NULL)),
  consent_verified_by_name TEXT,
  approved_at TEXT,
  consent_file_id TEXT CHECK ((approved_at IS NULL) = (consent_file_id IS NULL)),
  archive_failed_at TEXT,
  archive_error TEXT,
  answered_message_id TEXT CHECK (answered_message_id <> ''),
  answered_at TEXT CHECK ((answered_message_id IS NULL) = (answered_at IS NULL)),
  sent_holder_name TEXT,
  CHECK ((article_id IS NULL) <> (group_id IS NULL)),
  CHECK (created_at IS NULL OR cleanup_at IS NULL),
  CHECK (discarded_at IS NULL OR created_at IS NOT NULL)
) STRICT;

INSERT INTO artwork_batches_old (rowid, id, issue_id, article_id, group_id, link_id, form_key, provider_name, provider_email, tag, started_at, created_at, cleanup_at, mail_sent_at, mail_failed_at, mail_refused_at, discarded_at, reply_thread_id, reply_message_id, reply_received_at, reply_text, is_exact_consent, checked_at, consent_verified_at, consent_verified_by_email, consent_verified_by_name, approved_at, consent_file_id, archive_failed_at, archive_error, answered_message_id, answered_at, sent_holder_name)
SELECT
  t.rowid,
  t.id,
  t.issue_id,
  t.article_id,
  t.group_id,
  t.link_id,
  t.form_key,
  t.provider_name,
  t.provider_email,
  t.tag,
  t.started_at,
  t.created_at,
  t.cleanup_at,
  t.mail_sent_at,
  t.mail_failed_at,
  t.mail_refused_at,
  t.discarded_at,
  t.reply_thread_id,
  t.reply_message_id,
  t.reply_received_at,
  t.reply_text,
  t.is_exact_consent,
  t.checked_at,
  t.consent_verified_at,
  t.consent_verified_by_email,
  t.consent_verified_by_name,
  t.approved_at,
  t.consent_file_id,
  t.archive_failed_at,
  t.archive_error,
  t.answered_message_id,
  t.answered_at,
  t.sent_holder_name
FROM artwork_batches AS t
ORDER BY t.rowid;
DROP TABLE artwork_batches;
ALTER TABLE artwork_batches_old RENAME TO artwork_batches;
CREATE UNIQUE INDEX artwork_batches_one_tag_per_article ON artwork_batches (article_id, tag)
WHERE article_id IS NOT NULL;
CREATE UNIQUE INDEX artwork_batches_one_tag_per_group ON artwork_batches (group_id, tag)
WHERE group_id IS NOT NULL;
CREATE INDEX artwork_batches_by_link ON artwork_batches (link_id, started_at);
CREATE INDEX artwork_batches_by_issue ON artwork_batches (issue_id, created_at);
CREATE INDEX artwork_batches_by_claim ON artwork_batches (claim_key);

-- comment_digests
CREATE TABLE comment_digests_old (
  article_id TEXT PRIMARY KEY NOT NULL REFERENCES articles (id) ON DELETE CASCADE,
  reported_until TEXT,
  suggestion_hashes TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(suggestion_hashes)),
  claim_key TEXT,
  claimed_at TEXT CHECK (claimed_at IS NULL OR claim_key IS NOT NULL)
) STRICT;

INSERT INTO comment_digests_old (rowid, article_id, reported_until, suggestion_hashes)
SELECT
  t.rowid,
  t.article_id,
  t.reported_until,
  t.suggestion_hashes
FROM comment_digests AS t
ORDER BY t.rowid;
DROP TABLE comment_digests;
ALTER TABLE comment_digests_old RENAME TO comment_digests;

CREATE TRIGGER record_author_inserted
AFTER INSERT ON article_authors
WHEN (SELECT created_at FROM articles WHERE id = NEW.article_id) IS NOT NULL
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM articles WHERE id = NEW.article_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_author_changed
AFTER UPDATE OF name, email, position ON article_authors
WHEN (SELECT created_at FROM articles WHERE id = NEW.article_id) IS NOT NULL
  AND (OLD.name IS NOT NEW.name OR OLD.email IS NOT NEW.email OR OLD.position IS NOT NEW.position)
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM articles WHERE id = NEW.article_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_final_version_inserted
AFTER INSERT ON final_versions
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM articles WHERE id = NEW.article_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_final_version_changed
AFTER UPDATE OF cancelled_at, replaced_at, pdf_file_id, pdf_hash, marked_at ON final_versions
WHEN
  (OLD.cancelled_at IS NOT NEW.cancelled_at OR OLD.replaced_at IS NOT NEW.replaced_at OR
   OLD.pdf_file_id IS NOT NEW.pdf_file_id OR OLD.pdf_hash IS NOT NEW.pdf_hash OR
   OLD.marked_at IS NOT NEW.marked_at)
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM articles WHERE id = NEW.article_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_clause_inserted
AFTER INSERT ON article_clauses
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM articles WHERE id = NEW.article_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_clause_changed
AFTER UPDATE OF author_name, author_email, state, clause_key, sent_at, error, reply_thread_id,
  reply_message_id, reply_received_at, is_exact_consent, consent_verified_at, approved_at,
  archive_failed_at, archive_error
ON article_clauses
WHEN
  (OLD.author_name IS NOT NEW.author_name OR OLD.author_email IS NOT NEW.author_email OR
   OLD.state IS NOT NEW.state OR OLD.clause_key IS NOT NEW.clause_key OR
   OLD.sent_at IS NOT NEW.sent_at OR OLD.error IS NOT NEW.error OR
   OLD.reply_thread_id IS NOT NEW.reply_thread_id OR
   OLD.reply_message_id IS NOT NEW.reply_message_id OR
   OLD.reply_received_at IS NOT NEW.reply_received_at OR
   OLD.is_exact_consent IS NOT NEW.is_exact_consent OR
   OLD.consent_verified_at IS NOT NEW.consent_verified_at OR
   OLD.approved_at IS NOT NEW.approved_at OR
   OLD.archive_failed_at IS NOT NEW.archive_failed_at OR
   OLD.archive_error IS NOT NEW.archive_error)
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM articles WHERE id = NEW.article_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_clause_answered
AFTER UPDATE OF answered_message_id, answered_at ON article_clauses
WHEN
  (OLD.answered_message_id IS NOT NEW.answered_message_id OR
   OLD.answered_at IS NOT NEW.answered_at)
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM articles WHERE id = NEW.article_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_link_inserted
AFTER INSERT ON links
WHEN NEW.kind = 'article'
BEGIN
  INSERT INTO record_marks (kind, issue_id) VALUES ('registry', '')
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_link_revoked
AFTER UPDATE OF revoked_at ON links
WHEN NEW.kind = 'article'
  AND (OLD.revoked_at IS NOT NEW.revoked_at)
BEGIN
  INSERT INTO record_marks (kind, issue_id) VALUES ('registry', '')
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_batch
AFTER UPDATE OF created_at, discarded_at, provider_name, provider_email, mail_sent_at,
  mail_failed_at, mail_refused_at, reply_thread_id, reply_message_id, reply_received_at,
  is_exact_consent, consent_verified_at, approved_at, archive_failed_at, archive_error
ON artwork_batches
WHEN NEW.created_at IS NOT NULL AND
  (OLD.created_at IS NOT NEW.created_at OR OLD.discarded_at IS NOT NEW.discarded_at OR
   OLD.provider_name IS NOT NEW.provider_name OR OLD.provider_email IS NOT NEW.provider_email OR
   OLD.mail_sent_at IS NOT NEW.mail_sent_at OR OLD.mail_failed_at IS NOT NEW.mail_failed_at OR
   OLD.mail_refused_at IS NOT NEW.mail_refused_at OR
   OLD.reply_thread_id IS NOT NEW.reply_thread_id OR
   OLD.reply_message_id IS NOT NEW.reply_message_id OR
   OLD.reply_received_at IS NOT NEW.reply_received_at OR
   OLD.is_exact_consent IS NOT NEW.is_exact_consent OR
   OLD.consent_verified_at IS NOT NEW.consent_verified_at OR
   OLD.approved_at IS NOT NEW.approved_at OR
   OLD.archive_failed_at IS NOT NEW.archive_failed_at OR
   OLD.archive_error IS NOT NEW.archive_error)
BEGIN
  INSERT INTO record_marks (kind, issue_id) VALUES ('evidence', NEW.issue_id)
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_batch_answered
AFTER UPDATE OF answered_message_id, answered_at ON artwork_batches
WHEN NEW.created_at IS NOT NULL AND
  (OLD.answered_message_id IS NOT NEW.answered_message_id OR
   OLD.answered_at IS NOT NEW.answered_at)
BEGIN
  INSERT INTO record_marks (kind, issue_id) VALUES ('evidence', NEW.issue_id)
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_artwork
AFTER UPDATE OF batch_id, position, author, source, stored_name, removed_at ON artworks
WHEN NEW.batch_id IS NOT NULL AND
  (OLD.batch_id IS NOT NEW.batch_id OR OLD.position IS NOT NEW.position OR
   OLD.author IS NOT NEW.author OR OLD.source IS NOT NEW.source OR
   OLD.stored_name IS NOT NEW.stored_name OR OLD.removed_at IS NOT NEW.removed_at)
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM links WHERE id = NEW.link_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_issue_evidence
AFTER UPDATE OF completed_at ON issues
WHEN NEW.completed_at IS NOT NULL AND OLD.completed_at IS NULL
BEGIN
  INSERT INTO record_marks (kind, issue_id) VALUES ('evidence', NEW.id)
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_issue_registry
AFTER UPDATE OF name, folder_id, completed_at, closed_at, evidence_spreadsheet_id, started_at,
  removed_at
ON issues
WHEN NEW.completed_at IS NOT NULL AND
  (OLD.name IS NOT NEW.name OR OLD.folder_id IS NOT NEW.folder_id OR
   OLD.completed_at IS NOT NEW.completed_at OR OLD.closed_at IS NOT NEW.closed_at OR
   OLD.evidence_spreadsheet_id IS NOT NEW.evidence_spreadsheet_id OR
   OLD.started_at IS NOT NEW.started_at OR OLD.removed_at IS NOT NEW.removed_at)
BEGIN
  INSERT INTO record_marks (kind, issue_id) VALUES ('registry', '')
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_author_deleted
AFTER DELETE ON article_authors
WHEN (SELECT created_at FROM articles WHERE id = OLD.article_id) IS NOT NULL
BEGIN
  INSERT INTO record_marks (kind, issue_id)
  VALUES ('evidence', (SELECT issue_id FROM articles WHERE id = OLD.article_id))
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_article
AFTER UPDATE OF name, created_at, doc_id, folder_id, licences_folder_id, handed_over_at,
  handover_cancelled_at, proofread_at, proofread_by_email, proofread_by_name,
  proofreading_cancelled_at, removed_at
ON articles
WHEN NEW.created_at IS NOT NULL AND
  (OLD.name IS NOT NEW.name OR OLD.created_at IS NOT NEW.created_at OR
   OLD.doc_id IS NOT NEW.doc_id OR OLD.folder_id IS NOT NEW.folder_id OR
   OLD.licences_folder_id IS NOT NEW.licences_folder_id OR
   OLD.handed_over_at IS NOT NEW.handed_over_at OR
   OLD.handover_cancelled_at IS NOT NEW.handover_cancelled_at OR
   OLD.proofread_at IS NOT NEW.proofread_at OR
   OLD.proofread_by_email IS NOT NEW.proofread_by_email OR
   OLD.proofread_by_name IS NOT NEW.proofread_by_name OR
   OLD.proofreading_cancelled_at IS NOT NEW.proofreading_cancelled_at OR
   OLD.removed_at IS NOT NEW.removed_at)
BEGIN
  INSERT INTO record_marks (kind, issue_id) VALUES ('evidence', NEW.issue_id)
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;
CREATE TRIGGER record_group
AFTER UPDATE OF created_at, name, folder_id, licences_folder_id, removed_at ON artwork_groups
WHEN NEW.created_at IS NOT NULL AND
  (OLD.created_at IS NOT NEW.created_at OR OLD.name IS NOT NEW.name OR
   OLD.folder_id IS NOT NEW.folder_id OR OLD.licences_folder_id IS NOT NEW.licences_folder_id OR
   OLD.removed_at IS NOT NEW.removed_at)
BEGIN
  INSERT INTO record_marks (kind, issue_id) VALUES ('evidence', NEW.issue_id)
  ON CONFLICT (kind, issue_id) DO UPDATE
    SET generation = generation + 1, attempts = 0, retry_at = NULL, last_error = NULL;
END;

COMMIT;

PRAGMA foreign_keys = ON;
