import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { Database } from 'remix/data-table'

import { migrateDatabase, openDatabase } from './database.server.ts'
import { createSeedState, type RepositoryState } from './fixtures.server.ts'
import { createInvoiceRepository } from './invoice-repository.server.ts'
import type { InvoiceRepository } from './invoice-repository.ts'
import type { Settings } from '../domain/invoice.ts'
import { createPeopleStore } from './people.server.ts'
import { people } from './schema.generated.ts'
import { prepareDatabase } from './seed.server.ts'
import { storeSettings } from './settings.server.ts'
import { createSignatureStore, type SignatureStore } from './signatures.server.ts'
import { writeInTurn } from './turn.server.ts'

/** The person every test database holds, whom the tests act as. */
export const TEST_PERSON_ID = 'a1'
export const TEST_PERSON_NAME = 'Testovací editor'

/** The first administrator, once `addTestAdministrator` made him one. */
export const TEST_ADMINISTRATOR = 'marek@vednemesicnik.test'

/** The day the tests of the store live on, before the start of `plan()`. */
export const TEST_TODAY = Temporal.PlainDate.from('2026-07-28')

/** Puts them into a database, once however many times it is asked. */
export async function addTestPerson(database: Database): Promise<void> {
  if ((await database.findOne(people, { where: { id: TEST_PERSON_ID } })) !== null) return
  await database.create(people, {
    display_name: TEST_PERSON_NAME,
    email: 'editor@vednemesicnik.test',
    first_seen_at: '2026-01-01T09:00:00.000Z',
    id: TEST_PERSON_ID,
  })
}

/** Makes Marek administer the app: he has signed in, since a change of Settings names him. */
export async function addTestAdministrator(
  database: Database,
  at = Temporal.Now.instant(),
): Promise<void> {
  await createPeopleStore(database).recordSignIn(TEST_ADMINISTRATOR, 'Marek Hrubý', at)
  await createAdministratorStore(database).seedFirst(TEST_ADMINISTRATOR, at)
}

/**
 * A database in memory with every migration applied and one person in it, since an act is recorded
 * under a row of `people`.
 *
 * @param state What it starts with, `null` for an empty one as production's first is.
 */
export async function openTestDatabase(
  state: RepositoryState | null = createSeedState(),
): Promise<Database> {
  let { database } = openDatabase(':memory:')
  await migrateDatabase(database)
  await prepareDatabase(database, state)
  await addTestPerson(database)
  return database
}

/** The app's own store, and the settings stored whole with no administrator asked. */
export type TestRepository = InvoiceRepository & {
  saveSettings(settings: Settings): Promise<Settings>
}

function testRepositoryOver(database: Database): TestRepository {
  return {
    ...createInvoiceRepository(database, () => TEST_TODAY),
    saveSettings: (next) =>
      writeInTurn(database, (transaction) => storeSettings(transaction, next)),
  }
}

/** The app's own store over a database of the test's own. */
export async function createTestRepository(
  state: RepositoryState | null = createSeedState(),
): Promise<TestRepository> {
  return testRepositoryOver(await openTestDatabase(state))
}

/** The store with the signatures beside it, over one database a test may also look into. */
export async function openTestStore(state: RepositoryState | null = createSeedState()): Promise<{
  database: Database
  repository: TestRepository
  signatures: SignatureStore
}> {
  let database = await openTestDatabase(state)
  return {
    database,
    repository: testRepositoryOver(database),
    signatures: createSignatureStore(database),
  }
}
