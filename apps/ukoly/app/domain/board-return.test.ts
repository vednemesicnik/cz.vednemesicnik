import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { boardAskedFrom, fromBoardSearch } from './board-return.ts'
import type { SolverFilter } from './solver-filter.ts'

describe('the way back to the board from a step on its card (11c)', () => {
  it('keeps the filter, the viewer as whoever opens the address', () => {
    let addresses: [filter: SolverFilter, search: string][] = [
      ['all', '?from=board'],
      ['none', '?from=board&solver=none'],
      [{ ids: ['jana'] }, '?from=board&solver=me'],
      [{ ids: ['cyril', 'jana'] }, '?from=board&solver=cyril&solver=me'],
    ]
    for (let [filter, search] of addresses) {
      assert.equal(fromBoardSearch(filter, 'jana'), search)
      assert.deepEqual(boardAskedFrom(new URLSearchParams(search), 'jana'), filter)
    }
  })

  it('leads there only what comes from there', () => {
    for (let search of ['', '?solver=me', '?from=task&solver=me']) {
      assert.equal(boardAskedFrom(new URLSearchParams(search), 'jana'), null)
    }
  })
})
