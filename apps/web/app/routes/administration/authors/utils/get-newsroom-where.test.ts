import { describe, expect, test } from 'vitest'

import { getNewsroomWhere } from './get-newsroom-where'

describe('getNewsroomWhere', () => {
  test('takes people in the newsroom', () => {
    expect(getNewsroomWhere(['in'])).toEqual({
      OR: [{ isInNewsroom: true, rosterId: { not: null } }],
    })
  })

  test('tells people outside it from authors the roster does not have', () => {
    expect(getNewsroomWhere(['outside', 'unlisted'])).toEqual({
      OR: [
        { isInNewsroom: false, rosterId: { not: null } },
        { rosterId: null },
      ],
    })
  })
})
