import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { askedOrder, hasOrder, isOrderedColumn, orderSearch } from './column-order.ts'

describe('the order of a column', () => {
  it('is people’s to decide in the backlog and in K řešení alone', () => {
    let states = ['backlog', 'ready', 'started', 'done', null]
    assert.deepEqual(states.filter(isOrderedColumn), ['backlog', 'ready'])
  })

  it('is asked for by the address its search writes', () => {
    for (let column of ['backlog', 'ready'] as const) {
      assert.equal(askedOrder(new URLSearchParams(orderSearch(column))), column)
    }
    for (let search of ['', '?order=', '?order=started', '?order=1']) {
      assert.equal(askedOrder(new URLSearchParams(search)), null, search)
    }
  })

  it('needs two tasks at least', () => {
    assert.deepEqual([0, 1, 2].map(hasOrder), [false, false, true])
  })
})
