import type { Database } from 'remix/data-table'
import { rawSql, sql } from 'remix/data-table'

import { oneAtATime } from '../database.server.ts'
import { newRowId } from '../row-id.server.ts'
import { readRow } from '../row-reader.server.ts'
import { stamp } from '../stamp.ts'

/**
 * Everybody who signed in to an app, in its `people` table:
 *
 * ```sql
 * CREATE TABLE people (
 *   id TEXT PRIMARY KEY NOT NULL,
 *   email TEXT NOT NULL UNIQUE,
 *   display_name TEXT,
 *   first_seen_at TEXT NOT NULL
 * ) STRICT;
 * ```
 *
 * A row of the app's names a person by `id`, with `REFERENCES people (id)`. The rows give nobody a
 * right: what somebody may do is the app's to decide.
 */
export type Person = {
  /** The name Google gave at the latest sign-in; `null` when it gave none. */
  displayName: string | null
  email: string
  id: string
}

export type PeopleStore = {
  /** The person with this address, or `null` for one who never signed in. */
  find(email: string): Promise<Person | null>
  /** Writes a sign-in: the row if there is none, and the name Google gave now. */
  recordSignIn(email: string, displayName: string, when: Temporal.Instant): Promise<void>
}

export function createPeopleStore(database: Database): PeopleStore {
  return {
    async find(email) {
      let result = await database.exec(
        sql`SELECT id, email, display_name FROM people WHERE email = ${email}`,
      )
      let found = result.rows?.[0]
      if (found === undefined) return null
      let row = readRow('people', found)
      return {
        displayName: row.optionalText('display_name') || null,
        email: row.text('email'),
        id: row.text('id'),
      }
    },

    async recordSignIn(email, displayName, when) {
      await oneAtATime(database, () =>
        database.exec(
          sql`INSERT INTO people (id, email, display_name, first_seen_at)
            VALUES (${newRowId()}, ${email}, ${displayName}, ${stamp(when)})
            ON CONFLICT (email) DO UPDATE SET display_name = excluded.display_name`,
        ),
      )
    },
  }
}

/* A first sign-in writes the person a moment before the session, so one this new is left to the
   next run. */
const SIGN_IN_GRACE = Temporal.Duration.from({ hours: 1 })

function quoted(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`
}

/** A condition for each column that refers to `people`, that it does not name the person. */
async function unnamedByReferences(database: Database): Promise<string> {
  let result = await database.exec(
    sql`SELECT tables.name AS name, keys."from" AS reference
      FROM sqlite_schema AS tables JOIN pragma_foreign_key_list(tables.name) AS keys
      WHERE tables.type = 'table' AND lower(keys."table") = 'people'`,
  )
  return (result.rows ?? [])
    .map((found) => {
      let row = readRow('pragma_foreign_key_list', found)
      let [table, column] = [quoted(row.text('name')), quoted(row.text('reference'))]
      return `AND NOT EXISTS (SELECT 1 FROM ${table} AS named WHERE named.${column} = people.id)`
    })
    .join('\n')
}

/**
 * Deletes the people nothing names, and answers how many went: no row that refers to them, whichever
 * table it is in, no session, nor the list of administrators, which also says who added each. The
 * references are read from the schema, so a new table needs nothing here. Whatever names a person
 * without a reference, but for those two, does not keep them.
 */
export function sweepPeople(database: Database, at: Temporal.Instant): Promise<number> {
  return oneAtATime(database, async () => {
    let result = await database.exec(
      rawSql(
        `DELETE FROM people
          WHERE first_seen_at < ?
            AND NOT EXISTS (SELECT 1 FROM sessions WHERE email = people.email)
            AND NOT EXISTS (SELECT 1 FROM administrators WHERE people.email IN (email, added_by))
            ${await unnamedByReferences(database)}`,
        [stamp(at.subtract(SIGN_IN_GRACE))],
      ),
    )
    return result.affectedRows ?? 0
  })
}
