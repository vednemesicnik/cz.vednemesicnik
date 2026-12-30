import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { sectionMove, sectionOrderValue } from './section-order.ts'

function moveBetween(before: string, after: string) {
  return sectionMove(sectionOrderValue([...before]), sectionOrderValue([...after]))
}

describe('sectionMove', () => {
  it('names the section that moved over others, with its places counted from one', () => {
    assert.deepEqual(moveBetween('ABCD', 'CABD'), { from: 3, kind: 'moved', name: 'C', to: 1 })
    assert.deepEqual(moveBetween('ABCD', 'ACDB'), { from: 2, kind: 'moved', name: 'B', to: 4 })
  })

  it('names both of two neighbours that changed places, in the order before', () => {
    assert.deepEqual(moveBetween('ABCD', 'ACBD'), { kind: 'swapped', names: ['B', 'C'] })
    assert.deepEqual(moveBetween('AB', 'BA'), { kind: 'swapped', names: ['A', 'B'] })
  })

  it('takes a name with a comma and quotes for one name', () => {
    let [spolek, akce] = ['Spolek', 'Besedy, „výstavy“ a "akce"']
    assert.deepEqual(
      sectionMove(sectionOrderValue([spolek, akce]), sectionOrderValue([akce, spolek])),
      { kind: 'swapped', names: [spolek, akce] },
    )
  })
})
