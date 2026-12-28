/*
 * The confirmation a corrective document was issued by.
 *
 * Its own column rather than one of `write_off_key` / `returned_key`, because those record an
 * act performed *on* the invoice and this records the act that *made* the row: issuing a
 * correction inserts a document instead of moving the one it corrects, so there is nowhere on
 * the original for the press to be remembered.
 *
 * Indexed, where the three keys beside it are not: they are compared against one invoice's own
 * rows, which are loaded already, and this one is a lookup across the table made before a
 * number out of the `ODD` run is spent — and a spent number is never handed out again.
 */
ALTER TABLE invoices ADD COLUMN act_key TEXT;

CREATE INDEX invoices_by_act_key ON invoices (act_key);
