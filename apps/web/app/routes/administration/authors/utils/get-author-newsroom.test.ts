import { describe, expect, test } from 'vitest'

import { getAuthorNewsroom } from './get-author-newsroom'

const editor = { name: 'Redaktorka/redaktor' }
const photographer = { name: 'Fotografka/fotograf' }

describe('getAuthorNewsroom', () => {
  test('names the roles of a person in the newsroom', () => {
    expect(
      getAuthorNewsroom({
        isInNewsroom: true,
        newsroomRoles: [editor, photographer],
        rosterId: 'p1',
      }),
    ).toEqual({
      roleNames: ['Redaktorka/redaktor', 'Fotografka/fotograf'],
      stateLabel: 'V redakci',
      summary: 'V redakci: Redaktorka/redaktor, Fotografka/fotograf',
    })
  })

  test('says only the state of a person without a role', () => {
    expect(
      getAuthorNewsroom({
        isInNewsroom: true,
        newsroomRoles: [],
        rosterId: 'p1',
      })?.summary,
    ).toBe('V redakci')
  })

  test('keeps the roles of a person outside, but not on the line', () => {
    expect(
      getAuthorNewsroom({
        isInNewsroom: false,
        newsroomRoles: [editor],
        rosterId: 'p1',
      }),
    ).toEqual({
      roleNames: ['Redaktorka/redaktor'],
      stateLabel: 'Mimo redakci',
      summary: 'Mimo redakci',
    })
  })

  test('is null for an author the roster does not have', () => {
    expect(
      getAuthorNewsroom({
        isInNewsroom: false,
        newsroomRoles: [],
        rosterId: null,
      }),
    ).toBeNull()
  })
})
