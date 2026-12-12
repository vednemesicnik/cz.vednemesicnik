-- When a meeting was cancelled (#1383, `product.md` § Meeting states): UTC as ISO 8601 text with
-- milliseconds, `NULL` until then. Written in the same `UPDATE` as the state. The guest links hold
-- 14 days from it, and the archive shows it and sorts by it.
ALTER TABLE meetings ADD COLUMN cancelled_at TEXT;
