import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { canMove, nextStep, type TaskMove } from './task-moves.ts'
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

describe('what a card offers a member (11b)', () => {
  let states: TaskState[] = ['backlog', 'ready', 'started', 'done', 'cancelled']

  function stepsOf(...solvers: string[]) {
    let task = { solvers: solvers.map((id) => ({ id })) }
    return states.map((state) => nextStep({ ...task, state }, 'jana'))
  }

  it('is to take on a free task, to start their own and to finish it', () => {
    assert.deepEqual(stepsOf(), [null, 'take', null, null, null])
    assert.deepEqual(stepsOf('jana'), [null, 'start', 'finish', null, null])
    assert.deepEqual(stepsOf('marie', 'jana'), [null, 'start', 'finish', null, null])
  })

  it('is nothing where somebody else has it', () => {
    assert.deepEqual(stepsOf('marie'), [null, null, null, null, null])
  })
})
