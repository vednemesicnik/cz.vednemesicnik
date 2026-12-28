/*
 * Reversible in full but for one thing: every restored country reads `cz`, because that is
 * what every row held. A record that claimed otherwise was never in this database.
 */
UPDATE document_versions
   SET snapshot = json_remove(
         json_set(snapshot, '$.customer.ico',
                  json_extract(snapshot, '$.customer.identificationNumber')),
         '$.customer.identificationNumber')
 WHERE json_extract(snapshot, '$.customer.identificationNumber') IS NOT NULL;

ALTER TABLE invoices RENAME COLUMN customer_identification_number TO customer_ico;
ALTER TABLE customers RENAME COLUMN identification_number TO ico;
ALTER TABLE customers ADD COLUMN country TEXT NOT NULL DEFAULT 'cz';
