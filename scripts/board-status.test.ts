import { describe, expect, it } from 'vitest'

import { boardMove } from './board-status.ts'

const OPTIONS = [
  { id: 'todo', name: 'Todo' },
  { id: 'progress', name: 'In Progress' },
  { id: 'done', name: 'Done' },
]

describe('boardMove', () => {
  it('moves an item with no Status or one behind the target', () => {
    expect(boardMove(OPTIONS, null, 'Todo')).toEqual(OPTIONS[0])
    expect(boardMove(OPTIONS, 'Todo', 'In Progress')).toEqual(OPTIONS[1])
  })

  it('leaves an item at the target or further along', () => {
    expect(boardMove(OPTIONS, 'In Progress', 'In Progress')).toBeNull()
    expect(boardMove(OPTIONS, 'Done', 'In Progress')).toBeNull()
    expect(boardMove(OPTIONS, 'In Progress', 'Todo')).toBeNull()
  })

  it('leaves a board without the target column alone', () => {
    expect(boardMove(OPTIONS, 'Todo', 'In review')).toBeNull()
  })
})
