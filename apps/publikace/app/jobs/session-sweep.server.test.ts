import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createAccessDirectory } from '../data/access.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { people, sessions } from '../data/schema.generated.ts'
import { stamp } from '../domain/time.ts'
import { sweepSessions } from './session-sweep.server.ts'

const NIGHT = Temporal.Instant.from('2026-12-17T02:00:00Z')
const LONG_AGO = NIGHT.subtract({ hours: 24 * 30 })
const EVA = 'eva@vednemesicnik.test'
const JAKUB = 'jakub@vednemesicnik.test'
const JAN = 'jan@vednemesicnik.test'
const MARIE = 'marie@vednemesicnik.test'
const TOMAS = 'tomas@vednemesicnik.test'

describe('the sweep of the sessions and the people', () => {
  let opened: OpenDatabase

  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    let store = createPeopleStore(opened.database)
    for (let email of [EVA, JAKUB, JAN, MARIE]) await store.recordSignIn(email, '', LONG_AGO)
  })

  afterEach(() => opened.close())

  async function addSession(email: string, expiresAt: Temporal.Instant): Promise<void> {
    await opened.database.create(sessions, {
      created_at: stamp(LONG_AGO),
      data: '[{},{}]',
      email,
      expires_at: stamp(expiresAt),
      id: `session of ${email}`,
      last_seen_at: stamp(LONG_AGO),
    })
  }

  async function addressesLeft(): Promise<string[]> {
    let left = await opened.database.findMany(people, { orderBy: ['email', 'asc'] })
    return left.map(({ email }) => email)
  }

  it('forgets whom only an expired session named, not a signed-in one or a named account', async () => {
    await createAccessDirectory(opened.database).seedInitialAdmin(MARIE, LONG_AGO)
    await addSession(EVA, NIGHT)
    await addSession(JAN, NIGHT.add({ seconds: 1 }))

    await sweepSessions(opened.database, NIGHT)

    assert.deepEqual(await addressesLeft(), [JAN, MARIE])
  })

  it('keeps whoever changed Settings, also once they have no access', async () => {
    let directory = createAccessDirectory(opened.database)
    await directory.seedInitialAdmin(MARIE, LONG_AGO)
    await directory.addAccount(MARIE, JAKUB, LONG_AGO)
    let jakub = await directory.findAccount(JAKUB)
    await directory.setAdmin(MARIE, jakub!.id, true, LONG_AGO)
    let marie = await directory.findAccount(MARIE)
    assert.deepEqual(await directory.removeAccount(JAKUB, marie!.id, LONG_AGO), { ok: true })

    await sweepSessions(opened.database, NIGHT)

    assert.deepEqual(await addressesLeft(), [JAKUB, MARIE])
  })

  it('leaves somebody signing in right now, whose session may not be written yet', async () => {
    await createPeopleStore(opened.database).recordSignIn(TOMAS, '', NIGHT.subtract({ minutes: 1 }))
    await sweepSessions(opened.database, NIGHT)
    assert.deepEqual(await addressesLeft(), [TOMAS])
  })

  it('knows every table that refers to a person', async () => {
    let result = await opened.database.exec(
      sql`SELECT tables.name AS name, keys."from" AS reference
        FROM sqlite_schema AS tables JOIN pragma_foreign_key_list(tables.name) AS keys
        WHERE tables.type = 'table' AND keys."table" = 'people'`,
    )
    assert.deepEqual(
      (result.rows ?? []).map(({ name, reference }) => `${String(name)}.${String(reference)}`),
      ['settings_changes.person_id'],
    )
  })
})
