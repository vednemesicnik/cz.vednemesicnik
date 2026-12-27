import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { askedOrder, hasOrderMode, isOrderedColumn, orderSearch } from './column-order.ts'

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

  it('is a member’s to change on all of an open board, from two tasks on', () => {
    let open = { board: { closedAt: null }, filter: 'all', standing: 'member' } as const
    assert.deepEqual(
      [0, 1, 2].map((taskCount) => hasOrderMode(open, taskCount)),
      [false, false, true],
    )
    let closedAt = Temporal.Instant.from('2026-12-17T10:00:00Z')
    assert.equal(hasOrderMode({ ...open, board: { closedAt } }, 2), false)
    assert.equal(hasOrderMode({ ...open, filter: 'none' }, 2), false)
    assert.equal(hasOrderMode({ ...open, standing: 'not-member' }, 2), false)
  })
})
