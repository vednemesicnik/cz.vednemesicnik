import * as assert from '../assert.ts'
import { describe, it } from 'remix/test'

import { columnLetters } from './column-letters.ts'

describe('the letters of a column', () => {
  it('goes on after Z with two letters', () => {
    assert.deepEqual([0, 13, 25, 26, 51, 52, 701, 702].map(columnLetters), [
      'A',
      'N',
      'Z',
      'AA',
      'AZ',
      'BA',
      'ZZ',
      'AAA',
    ])
  })
})
