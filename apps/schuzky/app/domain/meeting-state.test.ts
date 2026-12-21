import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  canCancel,
  isArchived,
  canMove,
  MEETING_MOVES,
  type MeetingState,
  movesInto,
  stateOn,
} from './meeting-state.ts'

/* `product.md` § Meeting states, its arrows without the self-loops, written out apart from the
   table so a change to one of them fails here. */
const DIAGRAM: readonly (readonly [MeetingState, MeetingState])[] = [
  ['voting', 'pick'],
  ['voting', 'confirmed'],
  ['voting', 'cancelled'],
  ['pick', 'voting'],
  ['pick', 'confirmed'],
  ['pick', 'cancelled'],
  ['confirmed', 'pick'],
  ['confirmed', 'cancelled'],
  ['confirmed', 'past'],
]

const STATES: readonly MeetingState[] = ['voting', 'pick', 'confirmed', 'past', 'cancelled']

describe('canMove', () => {
  it('allows exactly the arrows of the diagram', () => {
    for (let from of STATES) {
      for (let to of STATES) {
        let isArrow = DIAGRAM.some(([start, end]) => start === from && end === to)
        assert.equal(canMove(from, to), isArrow, `${from} → ${to}`)
      }
    }
  })

  it('moves nothing out of Past or Cancelled', () => {
    assert.deepEqual(MEETING_MOVES.past, [])
    assert.deepEqual(MEETING_MOVES.cancelled, [])
  })
})

describe('canCancel', () => {
  let end = Temporal.PlainDateTime.from('2026-12-02T19:30')
  let canCancelAt = (time: string) => {
    let at = end.toPlainDate().toPlainDateTime(time).toZonedDateTime('Europe/Prague').toInstant()
    return STATES.filter((state) => canCancel({ confirmedEvent: { endsAt: end }, state }, at))
  }

  it('holds while the meeting votes, waits for its date, or its event has not ended', () => {
    assert.deepEqual(canCancelAt('19:29:59'), ['voting', 'pick', 'confirmed'])
    assert.deepEqual(canCancelAt('19:30'), ['voting', 'pick'])
  })
})

describe('movesInto', () => {
  it('lists the states a move may start from', () => {
    assert.deepEqual(movesInto('voting'), ['pick'])
    assert.deepEqual(movesInto('pick'), ['confirmed', 'voting'])
    assert.deepEqual(movesInto('cancelled'), ['confirmed', 'pick', 'voting'])
    assert.deepEqual(movesInto('past'), ['confirmed'])
  })
})

describe('stateOn', () => {
  let deadline = Temporal.PlainDate.from('2026-11-27')

  it('keeps a meeting voting through its last day of voting', () => {
    assert.equal(stateOn({ deadline, state: 'voting' }, deadline), 'voting')
  })

  it('reads a voting meeting as PickDate from the day after its deadline', () => {
    assert.equal(stateOn({ deadline, state: 'voting' }, deadline.add({ days: 1 })), 'pick')
  })

  it('leaves every other state as stored', () => {
    let later = deadline.add({ days: 30 })
    for (let state of ['pick', 'confirmed', 'past', 'cancelled'] as const) {
      assert.equal(stateOn({ deadline, state }, later), state)
    }
  })
})

describe('isArchived', () => {
  it('lists a past and a cancelled meeting in the archive, every other in the overview', () => {
    assert.equal(isArchived('past'), true)
    assert.equal(isArchived('cancelled'), true)
    for (let state of ['voting', 'pick', 'confirmed'] as const) {
      assert.equal(isArchived(state), false)
    }
  })
})
