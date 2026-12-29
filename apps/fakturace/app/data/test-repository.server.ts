import type { Database } from 'remix/data-table'

import { migrateDatabase, openDatabase } from './database.server.ts'
import { createSeedState, type RepositoryState } from './fixtures.server.ts'
import { createInvoiceRepository } from './invoice-repository.server.ts'
import type { InvoiceRepository } from './invoice-repository.ts'
import { prepareDatabase } from './seed.server.ts'
import { createSignatureStore, type SignatureStore } from './signatures.server.ts'

/**
 * A database in memory with every migration applied.
 *
 * @param state What it starts with, `null` for an empty one as production's first is.
 */
export async function openTestDatabase(
  state: RepositoryState | null = createSeedState(),
): Promise<Database> {
  let { database } = openDatabase(':memory:')
  await migrateDatabase(database)
  await prepareDatabase(database, state)
  return database
}

/** The app's own store over a database of the test's own. */
export async function createTestRepository(
  state: RepositoryState | null = createSeedState(),
): Promise<InvoiceRepository> {
  return createInvoiceRepository(await openTestDatabase(state))
}

/** The store with the signatures beside it, over one database a test may also look into. */
export async function openTestStore(state: RepositoryState | null = createSeedState()): Promise<{
  database: Database
  repository: InvoiceRepository
  signatures: SignatureStore
}> {
  let database = await openTestDatabase(state)
  return {
    database,
    repository: createInvoiceRepository(database),
    signatures: createSignatureStore(database),
  }
}
