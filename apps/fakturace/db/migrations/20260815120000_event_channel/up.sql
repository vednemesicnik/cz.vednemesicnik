/*
 * Which way a send went, on the send's own row.
 *
 * The history card puts the channel inside the sentence — "Odesláno e-mailem — adresa ·
 * jméno" — while `detail` is left holding the address alone, which is what makes the rule
 * for the actor's separator ("does this entry carry another datum?") answerable without
 * reading Czech back out of a string. `invoices.sent_via` is the latest channel and cannot
 * stand in: a second send by another route would relabel the first one's line.
 *
 * Null on every kind but `sent`, and on sends recorded before this column existed.
 */
ALTER TABLE invoice_events ADD COLUMN channel TEXT;
