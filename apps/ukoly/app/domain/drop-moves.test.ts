import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { COLUMN_STATES } from './board-columns.ts'
import { type DropMove, dropMove } from './drop-moves.ts'

type Row = Partial<Record<(typeof COLUMN_STATES)[number], DropMove>>

/** What each column does with a task of each column (`12b`), or nothing where it does not take it. */
function table(isSolver: boolean): Record<string, Row> {
  return Object.fromEntries(
    COLUMN_STATES.map((from) => [
      from,
      Object.fromEntries(
        COLUMN_STATES.flatMap((into) => {
          let move = dropMove(from, into, isSolver)
          return move === null ? [] : [[into, move]]
        }),
      ),
    ]),
  )
}

describe('what a card does in the column it is dropped into (12b)', () => {
  it('takes a solver through every step there and back', () => {
    assert.deepEqual(table(true), {
      backlog: { ready: 'ready' },
      done: { ready: 'reopen' },
      ready: { backlog: 'backlog', started: 'start' },
      started: { done: 'finish', ready: 'stop' },
    })
  })

  it('leaves work in progress to those who have it', () => {
    assert.deepEqual(table(false), {
      backlog: { ready: 'ready' },
      done: { ready: 'reopen' },
      ready: { backlog: 'backlog' },
      started: {},
    })
  })

  it('takes nothing cancelled', () => {
    for (let column of COLUMN_STATES) assert.equal(dropMove('cancelled', column, true), null)
  })
})
