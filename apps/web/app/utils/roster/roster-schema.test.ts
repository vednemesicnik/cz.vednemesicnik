import { describe, expect, test } from 'vitest'

import { rosterSchema } from './roster-schema'

const role = { id: 'r1', name: 'Redaktorka/redaktor', webLabel: 'Redakce' }
const jakub = {
  id: 'p1',
  isInNewsroom: true,
  name: 'Jakub Novák',
  roleIds: ['r1'],
}
const roster = { people: [jakub], removedIds: ['p9'], roles: [role] }

describe('rosterSchema', () => {
  test('takes a roster, people without a role included', () => {
    expect(
      rosterSchema.safeParse({
        ...roster,
        people: [jakub, { ...jakub, id: 'p2', roleIds: [] }],
      }).success,
    ).toBe(true)
  })

  test.each([
    ['without people', { ...roster, people: [] }],
    ['with a person twice', { ...roster, people: [jakub, jakub] }],
    ['with a role twice', { ...roster, roles: [role, role] }],
    ['with a role it does not name', { ...roster, roles: [] }],
    ['with a person who is removed as well', { ...roster, removedIds: ['p1'] }],
    [
      'with a name longer than an author may have',
      { ...roster, people: [{ ...jakub, name: 'a'.repeat(101) }] },
    ],
    ['with a blank name', { ...roster, people: [{ ...jakub, name: ' ' }] }],
    ['that is an error', { error: 'invalid_signature' }],
  ])('refuses a roster %s', (_case, answer) => {
    expect(rosterSchema.safeParse(answer).success).toBe(false)
  })
})
