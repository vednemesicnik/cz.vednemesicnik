import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PrismaClient } from '@generated/prisma/client'

import { createDatabaseAdapter } from '~/utils/create-database-adapter.server'

const MIGRATIONS_DIRECTORY = join(process.cwd(), 'prisma', 'migrations')

// A migration is SQL statements, each ending a line with `;`, and comments.
const readStatements = (migration: string) =>
  readFileSync(join(MIGRATIONS_DIRECTORY, migration, 'migration.sql'), 'utf8')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .split(/;\s*$/m)
    .map((statement) => statement.trim())
    .filter((statement) => statement !== '')

/**
 * A throwaway SQLite database with every migration applied, for a test that
 * must run a write the way the app's adapter runs it (a `where` comparing
 * dates, for one). Each call gets its own database, in memory: every statement
 * of a migration is a commit of its own, and in a file each would wait for the
 * disk, long enough on CI to outlast a hook's time limit.
 *
 * @returns The Prisma client and `cleanup`, which disconnects it; the database
 *   goes with the connection.
 */
export const createTestDatabase = async () => {
  const prisma = new PrismaClient({
    adapter: createDatabaseAdapter(':memory:'),
  })

  const migrations = readdirSync(MIGRATIONS_DIRECTORY, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()

  for (const migration of migrations) {
    for (const statement of readStatements(migration)) {
      // A pragma may answer with a row, which an execute refuses.
      if (/^PRAGMA/i.test(statement)) {
        await prisma.$queryRawUnsafe(statement)
      } else {
        await prisma.$executeRawUnsafe(statement)
      }
    }
  }

  const cleanup = () => prisma.$disconnect()

  return { cleanup, prisma }
}
