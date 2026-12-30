import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { createPeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createLinkStore } from '../data/links.server.ts'
import { people, sessions } from '../data/schema.generated.ts'
import { createSectionStore } from '../data/sections.server.ts'
import { stamp } from '../domain/time.ts'
import { sweepSessions } from './session-sweep.server.ts'

const NIGHT = Temporal.Instant.from('2026-12-17T02:00:00Z')
const LONG_AGO = NIGHT.subtract({ hours: 24 * 30 })
const EVA = 'eva.mala@vednemesicnik.test'
const JANA = 'jana.novakova@vednemesicnik.test'
const MARIE = 'marie.horakova@vednemesicnik.test'
const TOMAS = 'tomas.dvorak@vednemesicnik.test'

describe('the sweep of the sessions and the people', () => {
  let opened: OpenDatabase

  beforeEach(async () => {
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    let store = createPeopleStore(opened.database)
    for (let email of [EVA, JANA, MARIE, TOMAS]) await store.recordSignIn(email, email, LONG_AGO)
  })

  afterEach(() => opened.close())

  async function addSession(email: string, expiresAt: Temporal.Instant): Promise<void> {
    await opened.database.create(sessions, {
      created_at: stamp(LONG_AGO),
      data: '{}',
      email,
      expires_at: stamp(expiresAt),
      id: `session of ${email}`,
      last_seen_at: stamp(LONG_AGO),
    })
  }

  it('forgets whom only an expired session named, not a signed-in one, an administrator or who changed a link', async () => {
    await createAdministratorStore(opened.database).seedFirst(MARIE, LONG_AGO)
    await addSession(EVA, NIGHT)
    await addSession(TOMAS, NIGHT.add({ seconds: 1 }))
    let jana = await opened.database.findOne(people, { where: { email: JANA } })
    let draft = {
      description: null,
      label: 'Web',
      sectionId: null,
      url: 'https://www.external.test/',
    }
    let spolek = 'vsichni@vednemesicnik.test'
    await createSectionStore(opened.database).add(
      MARIE,
      { groupEmail: spolek, keepsContent: true, name: 'Spolek' },
      LONG_AGO,
    )
    let added = await createLinkStore(opened.database).add(
      { groups: [spolek], id: jana!.id },
      draft,
      LONG_AGO,
    )
    assert.equal(added.ok, true)

    await sweepSessions(opened.database, NIGHT)

    let left = await opened.database.findMany(people, { orderBy: ['email', 'asc'] })
    assert.deepEqual(
      left.map(({ email }) => email),
      [JANA, MARIE, TOMAS],
    )
  })
})
