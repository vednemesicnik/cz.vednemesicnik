/*
 * A corrective document stores the change it makes, with its sign: below zero lowers the
 * invoice, above zero raises it. Until now every one of them was a decrease stored as a
 * positive figure, and the surfaces turned it negative on the way out — which made the
 * direction a property of the document's kind instead of the data, and left no room for a
 * corrective document that raises the invoice (`Oprava a Zrušení Faktury CZ` 7o).
 *
 * Every corrective document written before this is a decrease, so each one with a positive
 * total is negated — its items, the snapshot of every filed version, and its own total, in
 * that order, because the first two find their rows through the third.
 */
UPDATE invoice_items
SET total = -total, unit_price = -unit_price
WHERE invoice_id IN (SELECT id FROM invoices WHERE series = 'correction' AND total > 0);

UPDATE document_versions
SET snapshot = json_set(
  snapshot,
  '$.total', -json_extract(snapshot, '$.total'),
  '$.items', (
    SELECT json_group_array(
      json_set(item.value,
        '$.total', -json_extract(item.value, '$.total'),
        '$.unitPrice', -json_extract(item.value, '$.unitPrice'))
    )
    FROM (SELECT value FROM json_each(document_versions.snapshot, '$.items') ORDER BY key) AS item
  )
)
WHERE invoice_id IN (SELECT id FROM invoices WHERE series = 'correction' AND total > 0);

UPDATE invoices SET total = -total WHERE series = 'correction' AND total > 0;
