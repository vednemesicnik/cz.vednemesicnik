/*
 * `Vystavil:` is the only word on an invoice that has to agree with a person, and until now
 * the sheet printed it as a literal — so a woman issuing from here signed every document
 * she wrote in somebody else's grammar.
 *
 * Two columns because the two answer different questions. The one on `accounts` is the
 * person's own choice, the way the signature beside it is; the one on `invoices` is what
 * that document prints, stamped at issue from the account that issues and never read live
 * again, so correcting a profile cannot restate a document already in a customer's hands.
 *
 * Not on `issuing_parties`: that table is content-addressed and `hashIssuer` is an address
 * into it, so a person-shaped value there would fork the parties by gender and make
 * `restampOpenDrafts` rewrite somebody's choice whenever the association edits its street.
 *
 * The default is the data migration. Every invoice ever written printed `Vystavil`, so
 * backfilling each row with that word puts on it exactly what is already on the paper.
 * Plain `TEXT` with no `CHECK`, like `status`, `series` and `rounding`: the domain type is
 * where a value outside the set is refused, and `readIssuerLabel` is where it falls back.
 */
ALTER TABLE accounts ADD COLUMN issuer_label TEXT NOT NULL DEFAULT 'Vystavil';

ALTER TABLE invoices ADD COLUMN issuer_label TEXT NOT NULL DEFAULT 'Vystavil';
