/*
 * The day the thing a history entry is about actually happened.
 *
 * `at` is when the entry was written, and for everything the app watched itself do that is the
 * same moment. A send recorded by hand is the exception: it happened in an envelope, possibly
 * days ago, and the person gives the day. Until now that day went only onto `invoices.sent_on`,
 * which holds the latest one — so a second send relabelled the first, exactly as the `channel`
 * column's own comment says of `sent_via`.
 *
 * Null therefore means "the app was there"; a date means "somebody told it afterwards, and this
 * is the day they gave". One column, because both readers come off that one fact: the history
 * row leads with `occurred_on ?? at`, and it is a hand-made record precisely when there is an
 * `occurred_on` at all.
 */
ALTER TABLE invoice_events ADD COLUMN occurred_on TEXT;
