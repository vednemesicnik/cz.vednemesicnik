import { setTimeout as wait } from 'node:timers/promises'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { createTestDatabase } from './testing/create-test-database.server'

const ROLE_ID = 'editor'

let cleanup: () => Promise<void>
let prisma: Awaited<ReturnType<typeof createTestDatabase>>['prisma']

const readName = async () => {
  const role = await prisma.newsroomRole.findUniqueOrThrow({
    where: { id: ROLE_ID },
  })
  return role.name
}

const rename = (name: string) =>
  prisma.newsroomRole.update({ data: { name }, where: { id: ROLE_ID } })

beforeAll(async () => {
  ;({ cleanup, prisma } = await createTestDatabase())
})

beforeEach(async () => {
  await prisma.newsroomRole.deleteMany()
  await prisma.newsroomRole.create({
    data: { id: ROLE_ID, name: 'stored', position: 0, webLabel: 'Editors' },
  })
})

afterAll(async () => {
  await cleanup()
})

describe('createDatabaseAdapter', () => {
  it("keeps a write made during another request's transaction that rolls back", async () => {
    let otherWrite: Promise<unknown> | undefined

    const transaction = prisma.$transaction(async (transaction) => {
      await transaction.newsroomRole.update({
        data: { name: 'rolled back' },
        where: { id: ROLE_ID },
      })
      // `then` sends it: a Prisma query waits until somebody asks for its result.
      otherWrite = rename('saved').then()
      // Long enough for the other write to reach the connection.
      await wait(20)
      throw new Error('refused')
    })

    await expect(transaction).rejects.toThrow('refused')
    await otherWrite
    expect(await readName()).toBe('saved')
  })

  it('hides what a transaction has not committed from a read outside it', async () => {
    let otherRead: Promise<string> | undefined

    await prisma.$transaction(async (transaction) => {
      await transaction.newsroomRole.update({
        data: { name: 'half done' },
        where: { id: ROLE_ID },
      })
      otherRead = readName()
      await wait(20)
      await transaction.newsroomRole.update({
        data: { name: 'done' },
        where: { id: ROLE_ID },
      })
    })

    expect(await otherRead).toBe('done')
  })

  it('ends a transaction that waits on itself at its timeout and lets the others on', async () => {
    const transaction = prisma.$transaction(
      async () => {
        await readName()
      },
      { timeout: 50 },
    )

    await expect(transaction).rejects.toMatchObject({ code: 'P2028' })
    expect(await readName()).toBe('stored')
  })

  it('ends a transaction whose commit fails, so the next writes stand on their own', async () => {
    const transaction = prisma.$transaction(async (transaction) => {
      // Moves the check of the missing role from the statement to the COMMIT.
      await transaction.$executeRawUnsafe('PRAGMA defer_foreign_keys = ON')
      await transaction.author.create({
        data: { name: 'Nobody', roleId: 'missing' },
      })
    })

    await expect(transaction).rejects.toThrow()
    expect(await prisma.author.count()).toBe(0)

    await rename('saved')
    const refused = prisma.$transaction(async () => {
      throw new Error('refused')
    })
    await expect(refused).rejects.toThrow('refused')
    await prisma.$transaction(async (transaction) => {
      await transaction.newsroomRole.findMany()
    })
    expect(await readName()).toBe('saved')
  })

  it('lets the others on after a transaction the adapter refuses', async () => {
    const transaction = prisma.$transaction(async () => {}, {
      // SQLite has no other level, so the adapter refuses it.
      isolationLevel: 'ReadCommitted' as 'Serializable',
    })

    await expect(transaction).rejects.toThrow()
    expect(await readName()).toBe('stored')
  })
})
