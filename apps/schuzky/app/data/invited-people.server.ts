import type { Database } from 'remix/data-table'
import { and, eq, isNull, ne, or } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { invitedPeople, type InvitedPeopleRow } from './schema.generated.ts'

/*
 * Whom the meetings invite, one row for each address, with the name the meetings show. Somebody of
 * the association who signed in has a row of `people` besides, by which the app knows them
 * (`architecture.md` § Data model); a guest has this one alone.
 */

/**
 * Keeps somebody a meeting invites, inside the caller's transaction. The name of a domain account
 * replaces the one kept, unless there is none to give: the directory knows none, or the account has the
 * address in its place. A guest's is theirs to give, so none is set here and an address seen before
 * keeps it.
 */
export async function keepInvitedPerson(
  database: Database,
  { email, kind, name }: InvitedPeopleRow,
): Promise<void> {
  let given = kind === 'domain' && name !== email ? name : null
  await database
    .query(invitedPeople)
    .upsert(
      { email, kind, name: given },
      { conflictTarget: ['email'], update: given === null ? { kind } : { kind, name: given } },
    )
}

/**
 * Gives whoever is invited under `email` the name Google gave at their sign-in, so that the meetings
 * they organise and are invited to show it also once their row of `people` is gone. A sign-in to which
 * Google gave no name passes the address in its place, which names nobody better than the directory.
 */
export async function nameInvitedPerson(
  database: Database,
  email: string,
  name: string,
): Promise<void> {
  if (name === '' || name === email) return
  await oneAtATime(database, () =>
    database.updateMany(
      invitedPeople,
      { name },
      {
        where: and(
          eq(invitedPeople.email, email),
          eq(invitedPeople.kind, 'domain'),
          or(isNull(invitedPeople.name), ne(invitedPeople.name, name)),
        ),
      },
    ),
  )
}
