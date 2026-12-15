import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { cancelledDates, dateHad } from './cancellation.ts'

/* 1 December, 21:00 in Prague: between the fixtures' first and second date. */
const AT = Temporal.Instant.from('2026-12-01T20:00:00Z')

function window(start: string, end: string) {
  return { endsAt: Temporal.PlainDateTime.from(end), startsAt: Temporal.PlainDateTime.from(start) }
}

const EVENT = window('2026-12-03T17:00', '2026-12-03T19:00')
const DELETED = { ...window('2026-12-02T18:00', '2026-12-02T19:30'), deletedAt: AT }

const PROPOSED = {
  confirmedEvent: null,
  deletedEvent: null,
  durationMinutes: 90,
  slots: [
    { startsAt: Temporal.PlainDateTime.from('2026-12-01T18:00') },
    { startsAt: Temporal.PlainDateTime.from('2026-12-02T18:00') },
    { startsAt: Temporal.PlainDateTime.from('2026-12-08T17:00') },
  ],
}

function texts(dates: ReturnType<typeof cancelledDates>): string[] {
  return dates.map(({ endsAt, startsAt }) => `${startsAt}/${endsAt}`)
}

describe('dateHad', () => {
  it('is the confirmed event, or else the one deleted in the calendar, or nothing', () => {
    assert.equal(dateHad({ confirmedEvent: EVENT, deletedEvent: null }), EVENT)
    assert.equal(dateHad({ confirmedEvent: null, deletedEvent: DELETED }), DELETED)
    assert.equal(dateHad({ confirmedEvent: null, deletedEvent: null }), null)
  })
})

describe('cancelledDates', () => {
  it('names every proposed date still to come, with the meeting’s length', () => {
    assert.deepEqual(texts(cancelledDates(PROPOSED, AT)), [
      '2026-12-02T18:00:00/2026-12-02T19:30:00',
      '2026-12-08T17:00:00/2026-12-08T18:30:00',
    ])
  })

  it('names none once every date has begun', () => {
    assert.deepEqual(cancelledDates(PROPOSED, AT.add({ hours: 24 * 10 })), [])
  })

  it('names the date the meeting had alone, with the event’s own end', () => {
    assert.deepEqual(texts(cancelledDates({ ...PROPOSED, confirmedEvent: EVENT }, AT)), [
      '2026-12-03T17:00:00/2026-12-03T19:00:00',
    ])
    assert.deepEqual(texts(cancelledDates({ ...PROPOSED, deletedEvent: DELETED }, AT)), [
      '2026-12-02T18:00:00/2026-12-02T19:30:00',
    ])
  })
})
