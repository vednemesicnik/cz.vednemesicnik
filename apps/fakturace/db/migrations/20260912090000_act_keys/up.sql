/*
 * The confirmation an act was written by, beside what the act wrote.
 *
 * A press whose answer never reached the browser looks exactly like one that never left, so
 * the same confirmation can be pressed twice. The key is minted when the server draws the
 * question and travels back with the form, which makes the repeat recognisable without
 * comparing the figures — two genuine payments of 4 500 Kč on the same day are two payments.
 *
 * Null for an act no question stands behind: the bulk mark-paid, the scheduler, a fixture.
 * Nullable rather than defaulted for that reason, and unindexed because the comparison runs
 * over one invoice's own rows, which are loaded already.
 */
ALTER TABLE payments ADD COLUMN act_key TEXT;
ALTER TABLE invoices ADD COLUMN write_off_key TEXT;
ALTER TABLE invoices ADD COLUMN returned_key TEXT;
