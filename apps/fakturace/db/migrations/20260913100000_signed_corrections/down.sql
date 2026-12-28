/*
 * The array goes through `json()` because SQLite does not carry a value's JSON subtype out of a
 * scalar subquery: without it `json_set` stores the items as a string.
 */
UPDATE invoice_items
SET total = -total, unit_price = -unit_price
WHERE invoice_id IN (SELECT id FROM invoices WHERE series = 'correction' AND total < 0);

UPDATE document_versions
SET snapshot = json_set(
  snapshot,
  '$.total', -json_extract(snapshot, '$.total'),
  '$.items', json((
    SELECT json_group_array(
      json_set(item.value,
        '$.total', -json_extract(item.value, '$.total'),
        '$.unitPrice', -json_extract(item.value, '$.unitPrice'))
    )
    FROM (SELECT value FROM json_each(document_versions.snapshot, '$.items') ORDER BY key) AS item
  ))
)
WHERE invoice_id IN (SELECT id FROM invoices WHERE series = 'correction' AND total < 0);

UPDATE invoices SET total = -total WHERE series = 'correction' AND total < 0;
