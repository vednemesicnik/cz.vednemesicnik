import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { freeText, startedText } from './overview-words.ts'

function spaced(text: (count: number) => string): (count: number) => string {
  return (count) => text(count).replaceAll(NBSP, ' ')
}

describe('the counts of a board (10d)', () => {
  it('take the form of their number', () => {
    assert.deepEqual([0, 1, 2, 4, 5, 22].map(spaced(freeText)), [
      '0 volných',
      '1 volný',
      '2 volné',
      '4 volné',
      '5 volných',
      '22 volných',
    ])
    assert.deepEqual([0, 1, 3, 5].map(spaced(startedText)), [
      '0 rozpracovaných',
      '1 rozpracovaný',
      '3 rozpracované',
      '5 rozpracovaných',
    ])
  })
})
