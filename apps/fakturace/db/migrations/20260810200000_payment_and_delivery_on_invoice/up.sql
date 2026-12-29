/*
 * How an invoice asks to be paid, and which way it leaves — both on the document.
 *
 * The customer record has carried `payment` and `delivery` since the initial schema, but
 * nothing on the invoice side ever read them, so the sheet printed "převodem" as a
 * constant and an invoice settled in cash said the wrong thing about itself.
 *
 * Copies rather than lookups, for the reason every snapshot on `invoices` exists: an
 * issued invoice is a tax document and must keep saying what it said. Correcting
 * somebody's standing preference next spring must not restate what they were asked for
 * last year.
 *
 * The defaults are what the document already claimed. Every row written before today was
 * printed with "Způsob úhrady: převodem" on it, and delivery had no other value to be —
 * so `bank` and `email` restate the existing paper rather than guessing at it.
 */
ALTER TABLE invoices ADD COLUMN delivery TEXT NOT NULL DEFAULT 'email';
ALTER TABLE invoices ADD COLUMN payment TEXT NOT NULL DEFAULT 'bank';
