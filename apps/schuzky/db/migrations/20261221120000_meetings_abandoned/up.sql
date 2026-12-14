-- Whether the app cancelled the meeting by itself, 14 days after its last proposed date (#1429,
-- `product.md` § Meeting states), rather than its organiser. Written in the same `UPDATE` as the
-- state and `cancelled_at`. The archive says why such a meeting ended, and its guests' links, over
-- since that day, do not open again.
ALTER TABLE meetings ADD COLUMN is_abandoned INTEGER NOT NULL DEFAULT 0
  CHECK (is_abandoned IN (0, 1));
