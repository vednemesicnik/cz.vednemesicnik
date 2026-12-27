import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { type StepOrigin, stepOrigin, stepSearch } from './step-return.ts'

describe('the way back to the list a step was taken from (11c, 16a)', () => {
  it('keeps the list and the filter of a board, the viewer as whoever opens the address', () => {
    let addresses: [origin: StepOrigin, search: string][] = [
      [{ filter: 'all', list: 'board' }, '?from=board'],
      [{ filter: 'none', list: 'board' }, '?from=board&solver=none'],
      [{ filter: { ids: ['jana'] }, list: 'board' }, '?from=board&solver=me'],
      [{ filter: { ids: ['cyril', 'jana'] }, list: 'board' }, '?from=board&solver=cyril&solver=me'],
      [{ list: 'my' }, '?from=my'],
    ]
    for (let [origin, search] of addresses) {
      assert.equal(stepSearch(origin, 'jana'), search)
      assert.deepEqual(stepOrigin(new URLSearchParams(search), 'jana'), origin)
    }
  })

  it('leads there only what comes from there', () => {
    for (let search of ['', '?solver=me', '?from=task&solver=me']) {
      assert.equal(stepOrigin(new URLSearchParams(search), 'jana'), null)
    }
  })
})
