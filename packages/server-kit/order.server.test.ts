import { createSession, Session } from 'remix/session'
import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { backToOrder, moveOf, moveTo, type MoveTarget, takeMove } from './order.server.ts'
import { newRowId } from './row-id.server.ts'

const ORDER = ['a', 'b', 'c', 'd']

describe('moveTo', () => {
  it('swaps the item with its neighbour, up or down', () => {
    assert.deepEqual(moveTo(ORDER, ORDER, 'b', 'up'), ['b', 'a', 'c', 'd'])
    assert.deepEqual(moveTo(ORDER, ORDER, 'b', 'down'), ['a', 'c', 'b', 'd'])
  })

  it('moves it to the start from anywhere', () => {
    assert.deepEqual(moveTo(ORDER, ORDER, 'd', 'top'), ['d', 'a', 'b', 'c'])
    assert.deepEqual(moveTo(ORDER, ORDER, 'a', 'top'), ORDER)
  })

  it('puts it at the place it was dragged to, either way', () => {
    assert.deepEqual(moveTo(ORDER, ORDER, 'd', 1), ['a', 'd', 'b', 'c'])
    assert.deepEqual(moveTo(ORDER, ORDER, 'a', 2), ['b', 'c', 'a', 'd'])
    assert.deepEqual(moveTo(ORDER, ORDER, 'b', 1), ORDER)
  })

  it('keeps it within the list', () => {
    assert.deepEqual(moveTo(ORDER, ORDER, 'a', 'up'), ORDER)
    assert.deepEqual(moveTo(ORDER, ORDER, 'd', 'down'), ORDER)
    assert.deepEqual(moveTo(ORDER, ORDER, 'a', 9), ['b', 'c', 'd', 'a'])
  })

  it('refuses an order other than the one seen, or an item not in it', () => {
    assert.equal(moveTo(ORDER, ['b', 'a', 'c', 'd'], 'a', 'down'), null)
    assert.equal(moveTo(ORDER, ['a', 'b'], 'a', 'down'), null)
    assert.equal(moveTo(ORDER, ORDER, 'e', 'up'), null)
  })

  it('leaves the order it was given alone', () => {
    let order = [...ORDER]
    moveTo(order, ORDER, 'a', 'down')
    assert.deepEqual(order, ORDER)
  })
})

describe('moveOf', () => {
  let ids = [newRowId(), newRowId()]
  let sent = (fields: Record<string, string>) => {
    let form = new FormData()
    for (let [name, value] of Object.entries({ seen: ids.join(','), ...fields })) {
      form.set(name, value)
    }
    return moveOf({ get: () => form })
  }

  it('reads a press of a button, whose form leaves the place empty', () => {
    assert.deepEqual(sent({ direction: 'up', to: '' }), { seen: ids, to: 'up' })
    assert.deepEqual(sent({ direction: 'down' }), { seen: ids, to: 'down' })
    assert.deepEqual(sent({ direction: 'top', to: '' }), { seen: ids, to: 'top' })
  })

  it('reads the place a drag ended at', () => {
    assert.deepEqual(sent({ to: '0' }), { seen: ids, to: 0 })
  })

  it('refuses anything else', () => {
    assert.equal(sent({}), null)
    assert.equal(sent({ direction: 'sideways' }), null)
    assert.equal(sent({ direction: 'up', to: '-1' }), null)
    assert.equal(sent({ direction: 'up', seen: 'a,b' }), null)
    assert.equal(sent({ direction: 'up', seen: '' }), null)
  })
})

describe('backToOrder and takeMove', () => {
  let contextOf = (session: Session) => ({
    get: (key: unknown) => (key === Session ? session : undefined),
  })
  let moved = (to: MoveTarget, isRefused = false) => {
    let session = createSession()
    let answer = backToOrder(contextOf(session), {
      anchor: 'link-b',
      href: '/links?order=s',
      id: 'b',
      isRefused,
      move: { seen: ORDER, to },
    })
    return { answer, next: createSession(session.id, session.data) }
  }

  it('comes back to the page after a button, and to the row after a drag', () => {
    let { answer } = moved('up')
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('Location'), '/links?order=s')
    assert.equal(moved(0).answer.headers.get('Location'), '/links?order=s#link-b')
  })

  it('tells the next page of the move once', () => {
    let { next } = moved('down')
    assert.deepEqual(takeMove(contextOf(next)), { by: 'down', id: 'b', isDone: true })
    assert.equal(takeMove(contextOf(createSession(next.id, next.data))), null)
  })

  it('tells a move that was refused, or that led nowhere, as not done', () => {
    let drag = { by: 'drag', id: 'b', isDone: false }
    assert.deepEqual(takeMove(contextOf(moved(2, true).next)), drag)
    assert.deepEqual(takeMove(contextOf(moved(1).next)), drag)
  })

  it('reads nothing else as a move', () => {
    let session = createSession()
    session.set('orderMove', { by: 'sideways', id: 'a', isDone: true })
    assert.equal(takeMove(contextOf(session)), null)
  })
})
