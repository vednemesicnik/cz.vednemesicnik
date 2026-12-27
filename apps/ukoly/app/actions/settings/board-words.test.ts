import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Board } from '../../data/boards.server.ts'
import { boardLine } from './board-words.ts'

const BOARD: Board = {
  addedAt: Temporal.Instant.from('2026-12-01T10:00:00Z'),
  addedBy: 'marie.horakova@vednemesicnik.test',
  closedAt: null,
  groupEmail: 'vsichni@vednemesicnik.test',
  hadTask: false,
  id: 'x',
  key: 'spolek',
  name: 'Spolek',
}

describe('the line of a board in Settings', () => {
  it('counts the tasks, and says who added a board that has none', () => {
    assert.equal(
      boardLine(BOARD, 'member', 0),
      '/boards/spolek · bez úkolů · Přidáno 1. 12. 2026 · od účtu marie.horakova@vednemesicnik.test',
    )
    assert.equal(boardLine(BOARD, 'member', 1), '/boards/spolek · 1 úkol')
    assert.equal(boardLine(BOARD, 'member', 4), '/boards/spolek · 4 úkoly')
    assert.equal(boardLine(BOARD, 'member', 5), '/boards/spolek · 5 úkolů')
  })

  it('counts the tasks of a closed board too', () => {
    let closed = { ...BOARD, closedAt: Temporal.Instant.from('2026-12-02T10:00:00Z') }
    assert.match(boardLine(closed, 'member', 2), /· 2 úkoly · Zavřeno 2\. 12\. 2026 · smaže se/)
  })
})
