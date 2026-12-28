/*
 * A filed version's snapshot holds its items as a JSON array, never as a string.
 *
 * `20260913100000_signed_corrections` rebuilds the items of a corrective document's snapshot
 * with `json_set(…, '$.items', (SELECT json_group_array(…)))`. SQLite does not carry the JSON
 * subtype out of a scalar subquery, so on a build that enforces it — 3.54, bundled with later
 * Node 26 releases — that migration stores the array as its own text. It cannot be edited once
 * applied, so this one turns any such string back into the array it spells, and touches nothing
 * else: on a database migrated by an older build no row matches.
 */
UPDATE document_versions
   SET snapshot = json_set(snapshot, '$.items', json(json_extract(snapshot, '$.items')))
 WHERE json_type(snapshot, '$.items') = 'text';
