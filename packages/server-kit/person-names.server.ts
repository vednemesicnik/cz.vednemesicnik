import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { readRow } from './row-reader.server.ts'

/**
 * What a screen calls somebody who did something, as `PersonName` of `packages/ui` draws it: the
 * name Google gave at the latest sign-in, with the address where another person has the same name,
 * or the address alone of somebody without a name.
 */
export type PersonName = { email: string | null; name: string } | { email: string; name: null }

/** The names of an app's people by the `id` of their row. */
export type PersonNames = ReadonlyMap<string, PersonName>

/**
 * Everybody in the app's `people`, as every history calls them. Of the table it reads `id`, `email`
 * and `display_name`. Whether a name tells who it is depends on everybody the app knows and not on
 * the page, so one person is called the same everywhere.
 *
 * A row that names a person keeps them in `people`, so read the rows first and then the names: each
 * of them is there.
 */
export async function readPersonNames(database: Database): Promise<PersonNames> {
  let result = await database.exec(sql`SELECT id, email, display_name FROM people`)
  let people = (result.rows ?? []).map((joined) => {
    let row = readRow('people', joined)
    return {
      displayName: row.optionalText('display_name') || null,
      email: row.text('email'),
      id: row.text('id'),
    }
  })

  let holders = Map.groupBy(people, (person) => person.displayName)
  return new Map(
    people.map(({ displayName, email, id }): [string, PersonName] => {
      if (displayName === null) return [id, { email, name: null }]
      let isShared = holders.get(displayName)!.length > 1
      return [id, { email: isShared ? email : null, name: displayName }]
    }),
  )
}
