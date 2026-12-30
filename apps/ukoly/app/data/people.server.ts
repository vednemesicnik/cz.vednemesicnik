import type { Database } from 'remix/data-table'
import {
  createPeopleStore as createKitPeopleStore,
  type PeopleStore as KitPeopleStore,
} from '@vednemesicnik/server-kit/sign-in/people.server.ts'

import { people } from './schema.generated.ts'

/** The server kit's store of who signed in, and the addresses the membership service is asked about. */
export type PeopleStore = KitPeopleStore & {
  /** The address of each of these people who has a row, by their `id`. */
  emailsOf(ids: readonly string[]): Promise<Map<string, string>>
}

export function createPeopleStore(database: Database): PeopleStore {
  return {
    ...createKitPeopleStore(database),

    async emailsOf(ids) {
      let rows = await Promise.all(ids.map((id) => database.find(people, id)))
      return new Map(rows.flatMap((row) => (row === null ? [] : [[row.id, row.email]])))
    },
  }
}
