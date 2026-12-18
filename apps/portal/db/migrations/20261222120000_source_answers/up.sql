-- The last answer of each source for each address (#1504, `architecture.md` § What it keeps).
--
-- `cards` is the answer as the contract keeps it, JSON of kind, count, total, oldestAt or dueOn
-- and href: never a name, a title or a field the contract does not know. A row is replaced by
-- each answer that passes and deleted when the source answers an empty list; it is both the cache
-- of a slow source and the card shown, as unavailable, while a source does not answer (product
-- decision 14). The nightly retention deletes a row 30 days after `received_at` (decision 17).
CREATE TABLE source_answers (
  email TEXT NOT NULL,
  source TEXT NOT NULL,
  cards TEXT NOT NULL,
  received_at TEXT NOT NULL,
  PRIMARY KEY (email, source)
) STRICT;

CREATE INDEX source_answers_received_at ON source_answers (received_at);
