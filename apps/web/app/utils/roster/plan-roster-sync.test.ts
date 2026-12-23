import { describe, expect, test } from 'vitest'

import { planRosterSync, type SyncedAuthor } from './plan-roster-sync'
import type { Roster } from './roster-schema'

const person = (
  id: string,
  name: string,
  rest: Partial<Roster['people'][number]> = {},
) => ({ id, isInNewsroom: true, name, roleIds: ['editor'], ...rest })

const roster = (
  people: Roster['people'],
  removedIds: string[] = [],
): Roster => ({
  people,
  removedIds,
  roles: [
    { id: 'editor', name: 'Redaktorka/redaktor', webLabel: 'Redakce' },
    { id: 'photographer', name: 'Fotografka/fotograf', webLabel: 'Fotografie' },
  ],
})

const author = (
  id: string,
  name: string,
  rest: Partial<SyncedAuthor> = {},
): SyncedAuthor => ({
  createdAt: new Date('2026-01-10'),
  hasAccount: false,
  id,
  isAssociation: false,
  isDeletable: false,
  isInNewsroom: false,
  isUntouched: false,
  name,
  newsroomRoleIds: [],
  rosterId: null,
  rosterReleasedAt: null,
  ...rest,
})

const synced = (
  id: string,
  rosterId: string,
  name: string,
  rest: Partial<SyncedAuthor> = {},
) =>
  author(id, name, {
    isInNewsroom: true,
    newsroomRoleIds: ['editor'],
    rosterId,
    ...rest,
  })

const NOTHING = {
  creates: [],
  deletedAuthorIds: [],
  links: [],
  missingRosterIds: [],
  releasedAuthorIds: [],
  updates: [],
}

describe('planRosterSync', () => {
  test('changes nothing on authors that follow the roster', () => {
    expect(
      planRosterSync(roster([person('p1', 'Jakub Novák')]), [
        synced('a1', 'p1', 'Jakub Novák'),
        author('guest', 'Pavel Říha'),
      ]),
    ).toEqual(NOTHING)
  })

  test('creates an author for a new person', () => {
    const jakub = person('p1', 'Jakub Novák')

    expect(planRosterSync(roster([jakub]), [])).toEqual({
      ...NOTHING,
      creates: [jakub],
    })
  })

  test.each([
    ['name', { name: 'Klára Malá' }],
    ['state', { isInNewsroom: false }],
    ['roles', { roleIds: ['editor', 'photographer'] }],
  ])('updates an author whose %s changed on the roster', (_field, change) => {
    const klara = person('p1', 'Klára Veselá', change)

    expect(
      planRosterSync(roster([klara]), [synced('a1', 'p1', 'Klára Veselá')]),
    ).toEqual({ ...NOTHING, updates: [{ authorId: 'a1', person: klara }] })
  })

  test('takes the same roles in another order as the same', () => {
    expect(
      planRosterSync(
        roster([
          person('p1', 'Klára Veselá', { roleIds: ['photographer', 'editor'] }),
        ]),
        [
          synced('a1', 'p1', 'Klára Veselá', {
            newsroomRoleIds: ['editor', 'photographer'],
          }),
        ],
      ),
    ).toEqual(NOTHING)
  })

  describe('by the name', () => {
    test('ties the one untied author of the name, however it is written', () => {
      const klara = person('p1', 'Klára Veselá')

      expect(
        planRosterSync(roster([klara]), [
          author('a1', `${'Klára'.normalize('NFD')}  Veselá`),
        ]),
      ).toEqual({ ...NOTHING, links: [{ authorId: 'a1', person: klara }] })
    })

    test.each([
      ['the author', 'Klára Ve\u200bselá', 'Klára Veselá'],
      ['the person', 'Klára Veselá', 'Klára Ve\u200bselá'],
      ['a letter and its accent', 'Kla\u200b\u0301ra Veselá', 'Klára Veselá'],
      ['a word with a byte order mark', 'Klára Ve\ufeffselá', 'Klára Veselá'],
    ])(
      'looks past an invisible character in %s',
      (_place, authorName, name) => {
        const klara = person('p1', name)

        expect(
          planRosterSync(roster([klara]), [author('a1', authorName)]),
        ).toEqual({ ...NOTHING, links: [{ authorId: 'a1', person: klara }] })
      },
    )

    test('creates an author when two untied authors have the name', () => {
      const jan = person('p1', 'Jan Novák')

      expect(
        planRosterSync(roster([jan]), [
          author('a1', 'Jan Novák'),
          author('a2', 'Jan Novák'),
        ]),
      ).toEqual({ ...NOTHING, creates: [jan] })
    })

    test('creates authors when two people have the name', () => {
      const people = [person('p1', 'Jan Novák'), person('p2', 'Jan Novák')]

      expect(
        planRosterSync(roster(people), [author('a1', 'Jan Novák')]),
      ).toEqual({ ...NOTHING, creates: people })
    })

    test('never ties the association', () => {
      const namesake = person('p1', 'Vedneměsíčník, z. s.')

      expect(
        planRosterSync(roster([namesake]), [
          author('a1', 'Vedneměsíčník, z. s.', { isAssociation: true }),
        ]),
      ).toEqual({ ...NOTHING, creates: [namesake] })
    })

    test('lets an untouched author give way to the one renamed to match', () => {
      const tereza = person('p1', 'Tereza Malá')

      expect(
        planRosterSync(roster([tereza]), [
          synced('empty', 'p1', 'Tereza Malá', {
            isDeletable: true,
            isUntouched: true,
          }),
          author('original', 'Tereza Malá', {
            createdAt: new Date('2025-01-10'),
          }),
        ]),
      ).toEqual({
        ...NOTHING,
        deletedAuthorIds: ['empty'],
        links: [{ authorId: 'original', person: tereza }],
      })
    })

    test('lets an untouched author give way to the one made later with an account', () => {
      const tereza = person('p1', 'Tereza Malá')

      expect(
        planRosterSync(roster([tereza]), [
          synced('empty', 'p1', 'Tereza Malá', {
            isDeletable: true,
            isUntouched: true,
          }),
          author('member', 'Tereza Malá', {
            createdAt: new Date('2026-02-10'),
            hasAccount: true,
          }),
        ]),
      ).toEqual({
        ...NOTHING,
        deletedAuthorIds: ['empty'],
        links: [{ authorId: 'member', person: tereza }],
      })
    })

    test('keeps an untouched author beside a guest added after it', () => {
      expect(
        planRosterSync(roster([person('p1', 'Tereza Malá')]), [
          synced('empty', 'p1', 'Tereza Malá', {
            isDeletable: true,
            isUntouched: true,
          }),
          author('guest', 'Tereza Malá', { createdAt: new Date('2026-02-10') }),
        ]),
      ).toEqual(NOTHING)
    })

    test('keeps an author with anything of its own beside a namesake', () => {
      expect(
        planRosterSync(roster([person('p1', 'Tereza Malá')]), [
          synced('a1', 'p1', 'Tereza Malá', { isDeletable: true }),
          author('guest', 'Tereza Malá'),
        ]),
      ).toEqual(NOTHING)
    })
  })

  describe('somebody gone from the roster', () => {
    const jakub = person('p1', 'Jakub Novák')

    test('deletes the author of an erased person when nothing holds it', () => {
      expect(
        planRosterSync(roster([jakub], ['p2']), [
          synced('a1', 'p1', 'Jakub Novák'),
          synced('a2', 'p2', 'Petr Dvořák', { isDeletable: true }),
        ]),
      ).toEqual({ ...NOTHING, deletedAuthorIds: ['a2'] })
    })

    test('unties the author of an erased person when something holds it', () => {
      expect(
        planRosterSync(roster([jakub], ['p2']), [
          synced('a1', 'p1', 'Jakub Novák'),
          synced('a2', 'p2', 'Petr Dvořák'),
        ]),
      ).toEqual({ ...NOTHING, releasedAuthorIds: ['a2'] })
    })

    test('ties the kept author again to a person who came back', () => {
      const petr = person('p3', 'Petr Dvořák')

      expect(
        planRosterSync(roster([petr], ['p2']), [
          synced('a2', 'p2', 'Petr Dvořák'),
        ]),
      ).toEqual({
        ...NOTHING,
        links: [{ authorId: 'a2', person: petr }],
        releasedAuthorIds: ['a2'],
      })
    })

    test('never gives an erased person’s author to a living namesake', () => {
      const jan = person('p2', 'Jan Novák')
      const empty = synced('a2', 'p2', 'Jan Novák', {
        isDeletable: true,
        isUntouched: true,
      })
      const createdAt = new Date('2025-01-10')

      expect(
        planRosterSync(roster([jan], ['p1']), [
          synced('a1', 'p1', 'Jan Novák', { createdAt }),
          empty,
        ]),
      ).toEqual({ ...NOTHING, releasedAuthorIds: ['a1'] })
      // The next run meets it untied.
      expect(
        planRosterSync(roster([jan], ['p1']), [
          author('a1', 'Jan Novák', {
            createdAt,
            hasAccount: true,
            rosterReleasedAt: new Date('2026-02-10'),
          }),
          empty,
        ]),
      ).toEqual(NOTHING)
    })

    test('ties the kept author once renamed, freed as the empty one was made', () => {
      const petr = person('p3', 'Petr Dvořák')
      const madeAt = new Date('2026-02-10')

      expect(
        planRosterSync(roster([petr], ['p2']), [
          author('a2', 'Petr Dvořák', { rosterReleasedAt: madeAt }),
          synced('empty', 'p3', 'Petr Dvořák', {
            createdAt: madeAt,
            isDeletable: true,
            isUntouched: true,
          }),
        ]),
      ).toEqual({
        ...NOTHING,
        deletedAuthorIds: ['empty'],
        links: [{ authorId: 'a2', person: petr }],
      })
    })

    test('only names a person missing without an erasure', () => {
      expect(
        planRosterSync(roster([jakub]), [
          synced('a1', 'p1', 'Jakub Novák'),
          synced('a2', 'p2', 'Petr Dvořák', { isDeletable: true }),
        ]),
      ).toEqual({ ...NOTHING, missingRosterIds: ['p2'] })
    })

    test('ties the author of a missing person added again under a new id', () => {
      const petr = person('p9', 'Petr Dvořák')

      expect(
        planRosterSync(roster([jakub, petr]), [
          synced('a1', 'p1', 'Jakub Novák'),
          synced('a2', 'p2', 'Petr Dvořák'),
        ]),
      ).toEqual({ ...NOTHING, links: [{ authorId: 'a2', person: petr }] })
    })

    test('never gives a missing person’s author to a namesake with their own', () => {
      expect(
        planRosterSync(roster([jakub]), [
          synced('a1', 'p1', 'Jakub Novák', {
            isDeletable: true,
            isUntouched: true,
          }),
          synced('a2', 'p2', 'Jakub Novák', {
            createdAt: new Date('2025-01-10'),
          }),
        ]),
      ).toEqual({ ...NOTHING, missingRosterIds: ['p2'] })
    })
  })
})
