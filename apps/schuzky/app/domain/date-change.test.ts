import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { canChangeDate, datesToChangeTo, isOnProposedDate } from './date-change.ts'

/* 1 December, 10:00 in Prague: after the fixture's first date, before the other three. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')

function window(start: string, end: string) {
  return { endsAt: Temporal.PlainDateTime.from(end), startsAt: Temporal.PlainDateTime.from(start) }
}

const EVENT = { ...window('2026-12-03T18:00', '2026-12-03T19:30'), cancelAttempt: null }

const MEETING = {
  confirmedEvent: EVENT,
  durationMinutes: 90,
  slots: ['2026-12-01T09:00', '2026-12-02T18:00', '2026-12-03T18:00', '2026-12-08T17:00'].map(
    (start, index) => ({ id: String(index + 1), startsAt: Temporal.PlainDateTime.from(start) }),
  ),
  state: 'confirmed' as const,
}

function ids(meeting: Parameters<typeof datesToChangeTo>[0], at = AT): string[] {
  return datesToChangeTo(meeting, at).map(({ id }) => id)
}

describe('isOnProposedDate', () => {
  it('asks for the date’s start and its length', () => {
    let start = Temporal.PlainDateTime.from('2026-12-03T18:00')
    assert.equal(isOnProposedDate(EVENT, start, 90), true)
    assert.equal(isOnProposedDate(EVENT, start, 60), false)
    assert.equal(isOnProposedDate(EVENT, start.add({ minutes: 15 }), 90), false)
  })
})

describe('datesToChangeTo', () => {
  it('lists the dates still to come but the one the event stands on', () => {
    assert.deepEqual(ids(MEETING), ['2', '4'])
  })

  it('lists the date the meeting was confirmed from once the event was moved off it', () => {
    let moved = { ...EVENT, ...window('2026-12-03T19:00', '2026-12-03T20:30') }
    assert.deepEqual(ids({ ...MEETING, confirmedEvent: moved }), ['2', '3', '4'])
  })

  it('leaves out a date from the minute it begins', () => {
    let start = Temporal.Instant.from('2026-12-02T17:00:00Z')
    assert.deepEqual(ids(MEETING, start.subtract({ seconds: 1 })), ['2', '4'])
    assert.deepEqual(ids(MEETING, start), ['4'])
  })

  it('lists nothing for a meeting that is not confirmed', () => {
    assert.deepEqual(ids({ ...MEETING, confirmedEvent: null, state: 'pick' }), [])
    assert.deepEqual(ids({ ...MEETING, state: 'cancelled' }), [])
  })
})

describe('canChangeDate', () => {
  it('is so until the event ends, also while it takes place', () => {
    let end = Temporal.Instant.from('2026-12-03T18:30:00Z')
    assert.equal(canChangeDate(MEETING, AT), true)
    assert.equal(canChangeDate(MEETING, end.subtract({ seconds: 1 })), true)
    assert.equal(canChangeDate(MEETING, end), false)
  })

  it('is not so without another date to come', () => {
    assert.equal(canChangeDate({ ...MEETING, slots: MEETING.slots.slice(0, 1) }, AT), false)
    assert.equal(canChangeDate({ ...MEETING, slots: MEETING.slots.slice(2, 3) }, AT), false)
  })

  it('is not so while a cancellation waits for the calendar, and is once it failed', () => {
    let attempted = (failedAt: Temporal.Instant | null) => ({
      ...MEETING,
      confirmedEvent: { ...EVENT, cancelAttempt: { failedAt } },
    })
    assert.equal(canChangeDate(attempted(null), AT), false)
    assert.equal(canChangeDate(attempted(AT), AT), true)
  })
})
