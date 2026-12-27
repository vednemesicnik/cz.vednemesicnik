import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { canMove, type TaskMove } from './task-moves.ts'
import type { TaskState } from './task-state.ts'

const MOVES: TaskMove[] = [
  'take',
  'let-go',
  'start',
  'stop',
  'finish',
  'ready',
  'backlog',
  'cancel',
  'restore',
  'reopen',
  'remove-solvers',
]

function movesOf(state: TaskState, isSolver: boolean): TaskMove[] {
  return MOVES.filter((move) => canMove(move, state, isSolver))
}

describe('what a member can do with a task (13b)', () => {
  it('follows its state and whether they have it', () => {
    assert.deepEqual(movesOf('backlog', false), ['take', 'ready', 'cancel'])
    assert.deepEqual(movesOf('ready', false), ['take', 'backlog', 'cancel', 'remove-solvers'])
    assert.deepEqual(movesOf('ready', true), [
      'let-go',
      'start',
      'backlog',
      'cancel',
      'remove-solvers',
    ])
    assert.deepEqual(movesOf('started', false), ['take', 'cancel', 'remove-solvers'])
    assert.deepEqual(movesOf('started', true), [
      'let-go',
      'stop',
      'finish',
      'cancel',
      'remove-solvers',
    ])
  })

  it('leaves a finished task only to be reopened and a cancelled one to be restored', () => {
    for (let isSolver of [false, true]) {
      assert.deepEqual(movesOf('done', isSolver), ['reopen'])
      assert.deepEqual(movesOf('cancelled', isSolver), ['restore'])
    }
  })
})
