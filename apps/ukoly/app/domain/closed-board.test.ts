import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { deletionDate } from './closed-board.ts'

describe('a closed board', () => {
  it('is deleted three years after the day it was closed in Prague', () => {
    assert.equal(deletionDate(Temporal.Instant.from('2026-06-30T10:00:00Z')), '30. 6. 2029')
    assert.equal(deletionDate(Temporal.Instant.from('2026-06-29T22:30:00Z')), '30. 6. 2029')
  })
})
