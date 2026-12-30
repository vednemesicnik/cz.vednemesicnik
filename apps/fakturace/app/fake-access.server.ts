import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { Database } from 'remix/data-table'

import { createAccessGroupStore } from './data/access-groups.server.ts'
import { createPeopleStore } from './data/people.server.ts'
import { FAKE_ACCOUNTS, FAKE_GROUP, FAKE_GROUPS } from './fake-people.ts'

/**
 * Lists the group and the second administrator of the fake deployment, as its first administrator
 * would have in Settings, which has signed in by then. What is listed already stays as it is.
 */
export async function listFakeAccess(database: Database): Promise<void> {
  let when = Temporal.Instant.from('2026-12-01T08:00:00Z')
  let { email: by, name: displayName } = FAKE_ACCOUNTS.editor
  await createPeopleStore(database).recordSignIn(by, displayName, when)
  let { name } = FAKE_GROUPS[FAKE_GROUP]
  await createAccessGroupStore(database).add(by, FAKE_GROUP, name, when)
  await createAdministratorStore(database, { changeField: 'administrator' }).add(
    by,
    FAKE_ACCOUNTS.administrator.email,
    when,
  )
}
