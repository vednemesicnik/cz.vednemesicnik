import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { boardNameField } from '../../../domain/settings-fields.ts'
import { boardNameAfter } from './board-name-after.ts'

const ADDED = Temporal.Instant.from('2026-12-17T10:00:00Z')

function daysLater(days: number): Temporal.Instant {
  return ADDED.add({ hours: 24 * days })
}

/** A change of the name of the board `redakce`, by the name it had before. */
function named(oldValue: string | null, at: Temporal.Instant, boardId = 'redakce') {
  return { at, field: boardNameField(boardId), oldValue }
}

describe('boardNameAfter', () => {
  it('is today’s name for a board nobody has renamed since', () => {
    let boards = [
      { id: 'spolek', name: 'Spolek' },
      { id: 'redakce', name: 'Redakce' },
    ]
    let changes = [named('Klub', daysLater(1), 'spolek'), named(null, ADDED)]
    assert.equal(boardNameAfter('redakce', ADDED, changes, boards), 'Redakce')
    assert.equal(boardNameAfter('redakce', ADDED, [], boards), 'Redakce')
  })

  it('is the name before the next change of it, however many follow', () => {
    let boards = [{ id: 'redakce', name: 'Redakce a web' }]
    let changes = [
      named('Redakce', daysLater(4)),
      named('Noviny', daysLater(2)),
      named(null, ADDED),
    ]
    assert.equal(boardNameAfter('redakce', daysLater(1), changes, boards), 'Noviny')
    assert.equal(boardNameAfter('redakce', daysLater(3), changes, boards), 'Redakce')
    assert.equal(boardNameAfter('redakce', daysLater(5), changes, boards), 'Redakce a web')
  })

  it('is the new name where one save changed both', () => {
    let boards = [{ id: 'redakce', name: 'Redakce' }]
    let changes = [named('Noviny', daysLater(1)), named(null, ADDED)]
    assert.equal(boardNameAfter('redakce', daysLater(1), changes, boards), 'Redakce')
  })

  it('is the name a deleted board was closed under', () => {
    let changes = [named('Ples', daysLater(9)), named(null, ADDED)]
    assert.equal(boardNameAfter('redakce', ADDED, changes, []), 'Ples')
  })
})
