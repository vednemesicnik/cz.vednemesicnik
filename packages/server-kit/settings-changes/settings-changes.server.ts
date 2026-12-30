import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { type PersonName, readPersonNames } from '../person-names.server.ts'
import { newRowId } from '../row-id.server.ts'
import { readRow } from '../row-reader.server.ts'
import { stamp } from '../stamp.ts'

/*
 * Who changed what in an app's Settings, kept for good and read at `/settings/changes`. A change is
 * one field: a save that changed three writes three rows of one moment. The app's migration creates
 * the table:
 *
 *   CREATE TABLE settings_changes (
 *     id TEXT PRIMARY KEY NOT NULL,
 *     at TEXT NOT NULL,
 *     person_id TEXT NOT NULL REFERENCES people (id),
 *     field TEXT NOT NULL CHECK (field <> ''),
 *     old_value TEXT,
 *     new_value TEXT,
 *     CHECK (old_value IS NOT new_value)
 *   ) STRICT;
 *
 * The fields are the app's, and so are their names on the page. The app's sweep of `people` keeps
 * everybody the table names.
 */

/** One field of Settings, before and after; `null` for a field with nothing in it. */
export type FieldChange = {
  field: string
  newValue: string | null
  oldValue: string | null
}

export type SettingsChange = FieldChange & {
  at: Temporal.Instant
  by: PersonName
  id: string
}

export type SettingsChangeStore = {
  /** Every change, newest first, those of one save in the order they were given. */
  all(): Promise<SettingsChange[]>
  latest(): Promise<SettingsChange | null>
}

/**
 * Writes what a save changed, inside the transaction of the save itself, so that neither stands
 * without the other. A field that stays as it stood is left out.
 *
 * @param transaction The caller's own, already in the queue of writes.
 * @param changes In the order Settings shows the fields.
 */
export async function recordSettingsChanges(
  transaction: Database,
  {
    at,
    changes,
    personId,
  }: { at: Temporal.Instant; changes: readonly FieldChange[]; personId: string },
): Promise<void> {
  /* The last one first: the list is read from the newest row, and one save keeps its order there. */
  for (let { field, newValue, oldValue } of changes.toReversed()) {
    if (oldValue === newValue) continue
    await transaction.exec(
      sql`INSERT INTO settings_changes (id, at, person_id, field, old_value, new_value)
          VALUES (${newRowId()}, ${stamp(at)}, ${personId}, ${field}, ${oldValue}, ${newValue})`,
    )
  }
}

/**
 * `recordSettingsChanges` for whoever is known by the address they signed in with, whose row
 * `people` has.
 *
 * @param actor The address, as `people` keeps it.
 */
export async function recordSettingsChangesOf(
  transaction: Database,
  { actor, at, changes }: { actor: string; at: Temporal.Instant; changes: readonly FieldChange[] },
): Promise<void> {
  let found = await transaction.exec(sql`SELECT id FROM people WHERE email = ${actor}`)
  let person = found.rows?.[0]
  if (person === undefined) throw new Error('Whoever changes Settings has no row in people.')
  await recordSettingsChanges(transaction, {
    at,
    changes,
    personId: readRow('people', person).text('id'),
  })
}

export function createSettingsChangeStore(database: Database): SettingsChangeStore {
  async function newest(limit: number): Promise<SettingsChange[]> {
    let result = await database.exec(
      sql`SELECT * FROM settings_changes ORDER BY at DESC, rowid DESC LIMIT ${limit}`,
    )
    let rows = result.rows ?? []
    if (rows.length === 0) return []

    let names = await readPersonNames(database)
    return rows.map((found) => {
      let row = readRow('settings_changes', found)
      return {
        at: row.stamp('at'),
        by: names.get(row.text('person_id'))!,
        field: row.text('field'),
        id: row.text('id'),
        newValue: row.optionalText('new_value'),
        oldValue: row.optionalText('old_value'),
      }
    })
  }

  return {
    /* SQLite takes a negative limit for none. */
    all: () => newest(-1),
    latest: async () => (await newest(1))[0] ?? null,
  }
}
