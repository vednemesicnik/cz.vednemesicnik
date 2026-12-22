import type { PrismaClient } from '@generated/prisma/client'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'

import { createTestDatabase } from '~/utils/testing/create-test-database.server'

import { getPositions } from './get-positions.server'

// Against a real SQLite: the filter and the order are the database's.
const database = vi.hoisted(() => ({ prisma: null as PrismaClient | null }))

vi.mock('~/utils/db.server', () => ({
  get prisma() {
    return database.prisma
  },
}))

let cleanup: (() => Promise<void>) | undefined

const prisma = () => {
  if (database.prisma === null) throw new Error('No test database')
  return database.prisma
}

const createAuthor = (
  name: string,
  isInNewsroom: boolean,
  newsroomRoleIds: string[],
) =>
  prisma().author.create({
    data: {
      isInNewsroom,
      name,
      newsroomRoles: { connect: newsroomRoleIds.map((id) => ({ id })) },
      role: { connect: { name: 'contributor' } },
    },
  })

describe('getPositions', () => {
  beforeAll(async () => {
    const testDatabase = await createTestDatabase()
    database.prisma = testDatabase.prisma
    cleanup = testDatabase.cleanup

    await prisma().authorRole.upsert({
      create: { level: 3, name: 'contributor' },
      update: {},
      where: { name: 'contributor' },
    })
  })

  afterAll(async () => {
    await cleanup?.()
  })

  test('has no position before the roster reaches the web', async () => {
    expect(await getPositions()).toEqual([])
  })

  test('lists the people in the newsroom under each of their roles', async () => {
    await prisma().newsroomRole.createMany({
      data: [
        { id: 'photo', name: 'Fotograf', position: 2, webLabel: 'Fotografie' },
        { id: 'editor', name: 'Redaktor', position: 0, webLabel: 'Redakce' },
        { id: 'proof', name: 'Korektor', position: 1, webLabel: 'Korektura' },
      ],
    })
    await createAuthor('Šimon Říha', true, ['editor', 'photo'])
    await createAuthor('Hana Malá', true, ['editor'])
    await createAuthor('Chrudoš Novák', true, ['editor'])
    await createAuthor('Čeněk Dvořák', true, ['editor'])
    // Outside the newsroom, and in it without a role
    await createAuthor('Alžběta Černá', false, ['proof', 'editor'])
    await createAuthor('Klára Dvořáková', true, [])

    expect(await getPositions()).toEqual([
      {
        id: 'editor',
        label: 'Redakce',
        members: ['Čeněk Dvořák', 'Hana Malá', 'Chrudoš Novák', 'Šimon Říha'],
      },
      { id: 'photo', label: 'Fotografie', members: ['Šimon Říha'] },
    ])
  })
})
