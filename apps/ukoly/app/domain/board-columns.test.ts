import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { type ColumnState, inColumns, isFree } from './board-columns.ts'

describe('inColumns', () => {
  it('gives every column, the empty ones too, and keeps the order of the tasks', () => {
    let tasks = (['done', 'backlog', 'done'] satisfies ColumnState[]).map((state, number) => ({
      number,
      state,
    }))
    assert.deepEqual(
      inColumns(tasks).map(({ state, tasks: ofState }) => [
        state,
        ofState.map(({ number }) => number),
      ]),
      [
        ['backlog', [1]],
        ['ready', []],
        ['started', []],
        ['done', [0, 2]],
      ],
    )
  })
})

describe('isFree', () => {
  it('is a task to be done that nobody has taken', () => {
    assert.equal(isFree({ solvers: [], state: 'ready' }), true)
    assert.equal(isFree({ solvers: ['jana'], state: 'ready' }), false)
    assert.equal(isFree({ solvers: [], state: 'backlog' }), false)
  })
})
