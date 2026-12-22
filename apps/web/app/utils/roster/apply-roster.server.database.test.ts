import type { PrismaClient } from '@generated/prisma/client'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest'

import { createTestDatabase } from '~/utils/testing/create-test-database.server'

import { applyRoster } from './apply-roster.server'
import type { Roster } from './roster-schema'

// Against a real SQLite: the unique roster id, the roles' relation and the
// transaction are what the writes stand on.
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

const EDITOR = {
  id: 'editor',
  name: 'Redaktorka/redaktor',
  webLabel: 'Redakce',
}
const PHOTOGRAPHER = {
  id: 'photographer',
  name: 'Fotografka/fotograf',
  webLabel: 'Fotografie',
}

const roster = (rest: Partial<Roster> = {}): Roster => ({
  people: [
    { id: 'p1', isInNewsroom: true, name: 'Jakub Novák', roleIds: ['editor'] },
  ],
  removedIds: [],
  roles: [EDITOR, PHOTOGRAPHER],
  ...rest,
})

const readAuthors = () =>
  prisma().author.findMany({
    orderBy: { name: 'asc' },
    select: {
      bio: true,
      isInNewsroom: true,
      name: true,
      newsroomRoles: { orderBy: { position: 'asc' }, select: { id: true } },
      role: { select: { name: true } },
      rosterId: true,
    },
  })

describe('applyRoster', () => {
  beforeAll(async () => {
    const testDatabase = await createTestDatabase()
    database.prisma = testDatabase.prisma
    cleanup = testDatabase.cleanup
  })

  beforeEach(async () => {
    await prisma().articleTag.deleteMany()
    await prisma().author.deleteMany()
    await prisma().newsroomRole.deleteMany()
  })

  afterAll(async () => {
    await cleanup?.()
  })

  test('adds a new person as an author with the lowest role', async () => {
    const { changes } = await applyRoster(roster())

    expect(await readAuthors()).toEqual([
      {
        bio: null,
        isInNewsroom: true,
        name: 'Jakub Novák',
        newsroomRoles: [{ id: 'editor' }],
        role: { name: 'contributor' },
        rosterId: 'p1',
      },
    ])
    expect(changes).toEqual([
      { change: 'create', entityId: expect.any(String) },
    ])
  })

  test('changes nothing the second time', async () => {
    await applyRoster(roster())

    expect(await applyRoster(roster())).toEqual({
      changes: [],
      links: [],
      missingRosterIds: [],
      releasedAuthorIds: [],
    })
  })

  test('takes the name, state and roles and leaves the bio and the author role', async () => {
    await applyRoster(roster())
    await prisma().author.update({
      data: {
        bio: 'Píše o knihách.',
        role: { connect: { name: 'coordinator' } },
      },
      where: { rosterId: 'p1' },
    })

    await applyRoster(
      roster({
        people: [
          {
            id: 'p1',
            isInNewsroom: false,
            name: 'Jakub Nový',
            roleIds: ['photographer'],
          },
        ],
      }),
    )

    expect(await readAuthors()).toEqual([
      {
        bio: 'Píše o knihách.',
        isInNewsroom: false,
        name: 'Jakub Nový',
        newsroomRoles: [{ id: 'photographer' }],
        role: { name: 'coordinator' },
        rosterId: 'p1',
      },
    ])
  })

  test('hands the person over from an untouched author to the renamed one', async () => {
    await applyRoster(roster())
    await prisma().author.create({
      data: {
        bio: 'Píše o knihách.',
        createdAt: new Date('2025-01-10'),
        id: 'original',
        name: 'Jakub Novák',
        role: { connect: { name: 'coordinator' } },
      },
    })

    const { changes, links } = await applyRoster(roster())

    expect(await readAuthors()).toEqual([
      expect.objectContaining({ bio: 'Píše o knihách.', rosterId: 'p1' }),
    ])
    expect(links).toEqual([{ authorId: 'original', rosterId: 'p1' }])
    expect(changes).toEqual([
      { change: 'update', entityId: 'original' },
      { change: 'delete', entityId: expect.any(String) },
    ])
  })

  test('deletes an erased person nothing holds and unties the other', async () => {
    const people = ['Jakub Novák', 'Klára Veselá', 'Petr Dvořák'].map(
      (name, index) => ({
        id: `p${index + 1}`,
        isInNewsroom: true,
        name,
        roleIds: ['editor'],
      }),
    )
    await applyRoster(roster({ people }))
    await prisma().articleTag.create({
      data: {
        author: { connect: { rosterId: 'p3' } },
        name: 'Knihy',
        slug: 'knihy',
      },
    })

    await applyRoster(roster({ removedIds: ['p2', 'p3'] }))

    expect(await readAuthors()).toEqual([
      expect.objectContaining({ name: 'Jakub Novák', rosterId: 'p1' }),
      {
        bio: null,
        isInNewsroom: false,
        name: 'Petr Dvořák',
        newsroomRoles: [],
        role: { name: 'contributor' },
        rosterId: null,
      },
    ])
  })

  test('follows the roles, their order and names, and tells of their holders', async () => {
    await applyRoster(roster())

    const { changes } = await applyRoster(
      roster({ roles: [PHOTOGRAPHER, { ...EDITOR, webLabel: 'Texty' }] }),
    )

    expect(
      await prisma().newsroomRole.findMany({ orderBy: { position: 'asc' } }),
    ).toEqual([
      { ...PHOTOGRAPHER, position: 0 },
      { ...EDITOR, position: 1, webLabel: 'Texty' },
    ])
    expect(changes).toEqual([
      { change: 'update', entityId: expect.any(String) },
    ])
  })

  test('drops a role the roster no longer has', async () => {
    await applyRoster(roster())
    await applyRoster(
      roster({
        people: [
          { id: 'p1', isInNewsroom: true, name: 'Jakub Novák', roleIds: [] },
        ],
        roles: [PHOTOGRAPHER],
      }),
    )

    expect(await prisma().newsroomRole.count()).toBe(1)
  })

  test('leaves everything as it was when a write fails', async () => {
    await applyRoster(roster())
    const before = await readAuthors()

    await expect(
      applyRoster(
        roster({
          people: [
            {
              id: 'p1',
              isInNewsroom: false,
              name: 'Jakub Nový',
              roleIds: [],
            },
            {
              id: 'p2',
              isInNewsroom: true,
              name: 'Klára Veselá',
              roleIds: ['unknown'],
            },
          ],
        }),
      ),
    ).rejects.toThrow()

    expect(await readAuthors()).toEqual(before)
  })
})
