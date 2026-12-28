/*
 * Whether a QR payment code is printed on the invoice.
 *
 * `9a` puts it in Nastavení → Fakturace as Ano/Ne, defaulting to Ano. It is a setting
 * rather than a per-invoice choice because it is a decision about how this association
 * bills, not about one document — and because a code that appeared on some invoices and
 * not others would teach a customer to look for something that is sometimes missing.
 *
 * `1` for existing rows, which is what the app has always done: every invoice with a
 * number has carried a code. The default preserves that rather than quietly turning it
 * off for a database that never got asked.
 */
ALTER TABLE settings ADD COLUMN qr_on_invoice INTEGER NOT NULL DEFAULT 1;
