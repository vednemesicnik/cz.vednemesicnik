import type { Database } from 'remix/data-table'

import { people, type PeopleRow } from './schema.generated.ts'

/**
 * Keeps somebody a meeting invites, inside the caller's transaction. The name of a domain account
 * replaces the one kept, unless the directory gave none; a guest's is theirs to give, so none is
 * set here and an address seen before keeps it.
 */
export async function keepPerson(
  database: Database,
  { email, kind, name }: PeopleRow,
): Promise<void> {
  let given = kind === 'domain' ? name : null
  await database
    .query(people)
    .upsert(
      { email, kind, name: given },
      { conflictTarget: ['email'], update: given === null ? { kind } : { kind, name: given } },
    )
}
