import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { BoardTask } from '../data/task-rows.server.ts'
import type { SolverFilter } from '../domain/solver-filter.ts'
import { cardDrops } from './card-drops.ts'

const JANA = { id: 'jana', name: 'Jana Nováková' }

function dropsOf(changes: Partial<BoardTask>, filter: SolverFilter = 'all'): string[] {
  let task: BoardTask = {
    doneAt: null,
    dueOn: null,
    id: 'task',
    number: 7,
    solvers: [],
    state: 'backlog',
    title: 'Doména',
    version: 1,
    ...changes,
  }
  let drops = cardDrops(task, { boardKey: 'spolek', filter, personId: JANA.id })
  return Object.entries(drops).map(([column, { href, isAsked, lands }]) =>
    [column, href.replace('/boards/spolek/tasks/7/', ''), isAsked ? 'asks' : '', lands]
      .filter(Boolean)
      .join(' '),
  )
}

describe('the drops of a card (12b)', () => {
  it('orders its own column and lands at the place in the other ordered one', () => {
    assert.deepEqual(dropsOf({}), [
      'backlog move?from=board&by=drag&order=backlog at-place',
      'ready ready?from=board&by=drag at-place',
    ])
  })

  it('asks before the backlog takes a task from its solvers, and for the result', () => {
    assert.deepEqual(dropsOf({ solvers: [JANA], state: 'ready' }), [
      'ready move?from=board&by=drag&order=ready at-place',
      'backlog backlog?from=board&by=drag asks at-place',
      'started start?from=board&by=drag first',
    ])
    assert.deepEqual(dropsOf({ state: 'ready' }).slice(1), [
      'backlog backlog?from=board&by=drag at-place',
    ])
    assert.deepEqual(dropsOf({ solvers: [JANA], state: 'started' }), [
      'ready stop?from=board&by=drag at-place',
      'done finish?from=board&by=drag asks first',
    ])
  })

  it('leaves a task somebody else works on where it is', () => {
    let solvers = [{ id: 'marie', name: 'Marie Horáková' }]
    assert.deepEqual(dropsOf({ solvers, state: 'started' }), [])
  })

  it('only changes the column on a filtered board', () => {
    assert.deepEqual(dropsOf({}, 'none'), ['ready ready?from=board&by=drag&solver=none last'])
    assert.deepEqual(dropsOf({ state: 'ready' }, 'none'), [
      'backlog backlog?from=board&by=drag&solver=none first',
    ])
  })
})
