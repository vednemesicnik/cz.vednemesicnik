import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { isDragged, type StepOrigin, stepOrigin, stepSearch } from './step-return.ts'

describe('the way back to the list a step was taken from (11c, 16a)', () => {
  it('keeps the list and the filter of a board, the viewer as whoever opens the address', () => {
    let addresses: [origin: StepOrigin, search: string][] = [
      [{ filter: 'all', list: 'board' }, '?from=board'],
      [{ filter: 'none', list: 'board' }, '?from=board&solver=none'],
      [{ filter: { ids: ['jana'] }, list: 'board' }, '?from=board&solver=me'],
      [{ filter: { ids: ['cyril', 'jana'] }, list: 'board' }, '?from=board&solver=cyril&solver=me'],
      [{ filter: 'all', isDrag: true, list: 'board' }, '?from=board&by=drag'],
      [{ filter: { ids: ['jana'] }, isDrag: true, list: 'board' }, '?from=board&by=drag&solver=me'],
      [{ list: 'my' }, '?from=my'],
    ]
    for (let [origin, search] of addresses) {
      assert.equal(stepSearch(origin, 'jana'), search)
      assert.deepEqual(stepOrigin(new URLSearchParams(search), 'jana'), origin)
    }
  })

  it('tells a card dragged on the board from its button', () => {
    let dragged = (search: string) => isDragged(stepOrigin(new URLSearchParams(search), 'jana'))
    assert.equal(dragged('?from=board&by=drag'), true)
    for (let search of ['?from=board', '?from=board&by=key', '?from=my&by=drag', '?by=drag']) {
      assert.equal(dragged(search), false)
    }
  })

  it('leads there only what comes from there', () => {
    for (let search of ['', '?solver=me', '?from=task&solver=me']) {
      assert.equal(stepOrigin(new URLSearchParams(search), 'jana'), null)
    }
  })
})
