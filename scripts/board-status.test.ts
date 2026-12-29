import { describe, expect, it } from 'vitest'

import { itemMove, type ProjectItem, parentStart } from './board-status.ts'

const OPTIONS = [
  { id: 'todo', name: 'Todo' },
  { id: 'progress', name: 'In Progress' },
  { id: 'done', name: 'Done' },
]

function item(
  current: string | null,
  field: ProjectItem['project']['field'] = { id: 'status', options: OPTIONS },
): ProjectItem {
  return {
    fieldValueByName: current === null ? null : { name: current },
    id: 'item',
    project: { field, id: 'project', title: 'Publikace' },
  }
}

describe('itemMove', () => {
  it('moves an item with no Status or one behind the target', () => {
    expect(itemMove(item(null), 'Todo')).toEqual({
      fieldId: 'status',
      option: OPTIONS[0],
    })
    expect(itemMove(item('Todo'), 'In Progress')).toEqual({
      fieldId: 'status',
      option: OPTIONS[1],
    })
  })

  it('leaves an item at the target or further along', () => {
    expect(itemMove(item('In Progress'), 'In Progress')).toEqual({
      reason: 'already In Progress',
    })
    expect(itemMove(item('Done'), 'In Progress')).toEqual({
      reason: 'already Done',
    })
    expect(itemMove(item('In Progress'), 'Todo')).toEqual({
      reason: 'already In Progress',
    })
  })

  it('names a missing column, so a renamed one shows', () => {
    expect(itemMove(item('Todo'), 'In review')).toEqual({
      reason: 'no "In review" column',
    })
  })

  it('leaves a board whose Status is missing or not a single-select field', () => {
    expect(itemMove(item('Todo', null), 'Todo')).toEqual({
      reason: 'no Status field',
    })
    expect(itemMove(item('Todo', {}), 'Todo')).toEqual({
      reason: 'no Status field',
    })
  })
})

describe('parentStart', () => {
  const planned = {
    assignees: { totalCount: 0 },
    state: 'OPEN' as const,
    status: { name: 'Backlog' },
  }

  it('starts and assigns an open issue nobody has started', () => {
    for (const status of [null, { name: 'Backlog' }, { name: 'Todo' }]) {
      expect(parentStart({ ...planned, status })).toEqual({
        needsAssignee: true,
        needsStatus: true,
      })
    }
  })

  it('leaves whoever is assigned already', () => {
    expect(parentStart({ ...planned, assignees: { totalCount: 1 } })).toEqual({
      needsAssignee: false,
      needsStatus: true,
    })
  })

  it('never moves a status back', () => {
    for (const name of ['In progress', 'In review', 'Done']) {
      expect(parentStart({ ...planned, status: { name } }).needsStatus).toBe(
        false,
      )
    }
  })

  it('leaves a closed issue alone', () => {
    expect(parentStart({ ...planned, state: 'CLOSED' })).toEqual({
      needsAssignee: false,
      needsStatus: false,
    })
  })
})
