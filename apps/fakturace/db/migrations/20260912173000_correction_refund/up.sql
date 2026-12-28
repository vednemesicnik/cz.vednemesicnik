/*
 * When the money went back to the customer, against a corrective document.
 *
 * A date and a key, and no amount: the corrective document is the amount, so a second figure
 * here could only ever disagree with the one on the row it hangs off. `7m · Oprava a Zrušení
 * Faktury` decided that — *„vrací se celý doklad"* — and a partial refund of one document is
 * not a case this app has.
 *
 * `refund_act_key` is the press this answers, beside `write_off_key` and `returned_key`. Not
 * indexed, unlike `act_key`: it is compared against one invoice's own row, which is loaded
 * already, rather than looked up across the table before a number is spent.
 */
ALTER TABLE invoices ADD COLUMN refunded_on TEXT;

ALTER TABLE invoices ADD COLUMN refund_act_key TEXT;
