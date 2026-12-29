/*
 * Whether the document printed a QR payment code, frozen onto the issuing party.
 *
 * `qr_on_invoice` already exists on `settings`, and reading it from there at render time
 * was the bug: the e-mail carrying a document claims the code is in the attachment, so a
 * setting turned on after issuing made that sentence a lie about a PDF nobody re-rendered.
 * The same live read also skipped the recurrence scheduler, whose render had no settings
 * to hand — so a person's invoices obeyed the switch and a standing order's did not.
 *
 * `1` for existing rows, which is what every document filed before this actually carried:
 * the setting arrived on 2026-08-03 and defaulted to on, and before that the code was
 * unconditional. Defaulting to `0` would restate history.
 */
ALTER TABLE issuing_parties ADD COLUMN qr_on_invoice INTEGER NOT NULL DEFAULT 1;
