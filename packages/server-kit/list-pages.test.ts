import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { listPage, placeOf, placeOfSuccessor } from './list-pages.ts'

function items(count: number): { id: string; order: number }[] {
  return Array.from({ length: count }, (_, order) => ({ id: `item-${order}`, order }))
}

describe('listPage', () => {
  it('has one page up to its size and another from the next item on', () => {
    assert.equal(listPage(items(20), 1, 20).pages, 1)
    assert.equal(listPage(items(21), 1, 20).pages, 2)
    assert.equal(listPage(items(21), 1, 20).shown.length, 20)
    assert.deepEqual(listPage(items(21), 2, 20).shown, [{ id: 'item-20', order: 20 }])
  })

  it('shows the last page for one that is gone, and one empty page of an empty list', () => {
    assert.equal(listPage(items(21), 9, 20).page, 2)
    assert.deepEqual(listPage([], 9, 20), { page: 1, pages: 1, shown: [] })
  })
})

describe('placeOf', () => {
  it('finds the page an item stands on, and nothing for one that is not listed', () => {
    assert.deepEqual(placeOf(items(21), 'item-19', 20), { id: 'item-19', page: 1 })
    assert.deepEqual(placeOf(items(21), 'item-20', 20), { id: 'item-20', page: 2 })
    assert.equal(placeOf(items(21), 'item-21', 20), null)
  })
})

describe('placeOfSuccessor', () => {
  function successorOf(count: number, left: number) {
    let listed = items(count).filter(({ order }) => order !== left)
    return placeOfSuccessor(listed, ({ order }) => order > left, 20)
  }

  it('is the next one, also when it moved over from the next page', () => {
    assert.deepEqual(successorOf(45, 5), { id: 'item-6', page: 1 })
    assert.deepEqual(successorOf(45, 19), { id: 'item-20', page: 1 })
  })

  it('is the one above at the end, on the page before when its own is gone', () => {
    assert.deepEqual(successorOf(45, 44), { id: 'item-43', page: 3 })
    assert.deepEqual(successorOf(41, 40), { id: 'item-39', page: 2 })
  })

  it('is nothing on an empty list', () => {
    assert.equal(successorOf(1, 0), null)
  })
})
