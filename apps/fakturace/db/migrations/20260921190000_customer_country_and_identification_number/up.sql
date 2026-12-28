/*
 * The customer loses its country, and its register number is widened in name.
 *
 * `country` held one of five values, two of which named no country at all, and exactly one
 * thing read it: whether to grey out the IČO field. The MVP invoices in the Czech Republic
 * only, so the column decides nothing — and a column that decides nothing is one the next
 * reader has to work out the truth about. Every row was `cz`.
 *
 * `ico` becomes `identification_number` because the field, not the validation, is what
 * widens: a foreign party has a register number too, and one day this column may hold one.
 * `supplier_ico` keeps its name — the association is Czech and stays Czech.
 *
 * The `UPDATE` is the half that is easy to miss. `document_versions.snapshot` is a whole
 * invoice as JSON, the billed party included, so a rename that stopped at the columns would
 * leave every filed document carrying a key nothing reads any more — and the IČO printed on
 * a PDF somebody already holds would vanish from the version beside it. The snapshot's
 * `sha256` is over the PDF's bytes, not over this text, so rewriting the key changes nothing
 * that is checked.
 */
ALTER TABLE customers DROP COLUMN country;
ALTER TABLE customers RENAME COLUMN ico TO identification_number;
ALTER TABLE invoices RENAME COLUMN customer_ico TO customer_identification_number;

UPDATE document_versions
   SET snapshot = json_remove(
         json_set(snapshot, '$.customer.identificationNumber',
                  json_extract(snapshot, '$.customer.ico')),
         '$.customer.ico')
 WHERE json_extract(snapshot, '$.customer.ico') IS NOT NULL;
