/*
 * An invoice remembers that the e-mail carrying it came back.
 *
 * `3b` shows this as a tag of its own — red, with the reason on a second line:
 * "Nedoručeno · adresa neexistuje". It is deliberately not a `status`: the document is
 * still issued and still owed, and the only thing that changed is that the customer
 * never saw it. Storing it as a status would have made "issued" and "undelivered"
 * mutually exclusive, which they are not.
 *
 * Two columns rather than one, and shaped exactly like `returned_on` / `returned_reason`
 * beside them: the reason is shown to a person, so it has to survive as text rather than
 * be re-derived from a code nobody wrote down.
 *
 * `undelivered_at` is a PlainDateTime string, not a date: bounces arrive within minutes
 * of a send, and the day alone would not tell two attempts apart.
 */
ALTER TABLE invoices ADD COLUMN undelivered_at TEXT;
ALTER TABLE invoices ADD COLUMN undelivered_reason TEXT;
