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

type NamedPerson = { email: string; id: string; name: PersonName }

/**
 * Everybody in the app's `people`, as every history calls them. Of the table it reads `id`, `email`
 * and `display_name`. Whether a name tells who it is depends on everybody the app knows and not on
 * the page, so one person is called the same everywhere.
 */
async function readNamedPeople(database: Database): Promise<NamedPerson[]> {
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
  return people.map(({ displayName, email, id }) => {
    if (displayName === null) return { email, id, name: { email, name: null } }
    let isShared = holders.get(displayName)!.length > 1
    return { email, id, name: { email: isShared ? email : null, name: displayName } }
  })
}

/**
 * The names by the `id` of the person's row. A row that names a person keeps them in `people`, so
 * read the rows first and then the names: each of them is there.
 */
export async function readPersonNames(database: Database): Promise<PersonNames> {
  return new Map((await readNamedPeople(database)).map(({ id, name }) => [id, name]))
}

/**
 * What to call the person of an address that is kept instead of their row, such as one a change of
 * Settings appointed: by the address alone once the app knows them no more.
 */
export async function readPersonNamesByEmail(
  database: Database,
): Promise<(email: string) => PersonName> {
  let names = new Map((await readNamedPeople(database)).map(({ email, name }) => [email, name]))
  return (email) => names.get(email) ?? { email, name: null }
}
