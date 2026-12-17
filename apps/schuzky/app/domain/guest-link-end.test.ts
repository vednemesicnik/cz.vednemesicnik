import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { MeetingState } from './meeting-state.ts'
import { guestLinkEnd } from './guest-link-end.ts'

function meeting(state: MeetingState, starts: string[], durationMinutes = 90) {
  return {
    deadline: Temporal.PlainDate.from('2026-11-27'),
    durationMinutes,
    slots: starts.map((start, index) => ({
      id: String(index + 1),
      startsAt: Temporal.PlainDateTime.from(start),
    })),
    state,
  }
}

const BEFORE = Temporal.Instant.from('2026-11-20T08:00:00Z')

describe('guestLinkEnd', () => {
  it('holds while voting until 14 days after the end of the latest proposed date', () => {
    let voting = meeting('voting', ['2026-12-08T18:00', '2026-12-01T18:00'])
    // 8 Dec 19:30 in Prague (UTC+1), plus 14 days.
    let endsAt = Temporal.Instant.from('2026-12-22T18:30:00Z')
    assert.deepEqual(guestLinkEnd(voting, BEFORE), { endsAt, status: 'open' })
    assert.deepEqual(guestLinkEnd(meeting('pick', ['2026-12-08T18:00']), BEFORE), {
      endsAt,
      status: 'open',
    })
    assert.deepEqual(guestLinkEnd(voting, endsAt), {
      ending: { reason: 'voting-over' },
      status: 'ended',
    })
  })

  it('counts the 14 days on the Prague wall clock across the change of time', () => {
    // 20 Oct 19:00 summer time; 14 days later it is 3 Nov 19:00 winter time, 18:00 UTC.
    let autumn = meeting('voting', ['2026-10-20T18:00'], 60)
    assert.deepEqual(guestLinkEnd(autumn, Temporal.Instant.from('2026-10-01T08:00:00Z')), {
      endsAt: Temporal.Instant.from('2026-11-03T18:00:00Z'),
      status: 'open',
    })
  })

  it('ends a confirmed meeting’s links with the end of its event, moved or not', () => {
    let confirmed = {
      ...meeting('confirmed', ['2026-12-01T18:00', '2026-12-08T18:00']),
      /* Confirmed on 1 December and moved in the calendar by an hour. */
      confirmedEvent: { endsAt: Temporal.PlainDateTime.from('2026-12-01T20:30') },
    }
    let endsAt = Temporal.Instant.from('2026-12-01T19:30:00Z')
    assert.deepEqual(guestLinkEnd(confirmed, BEFORE), { endsAt, status: 'open' })
    assert.deepEqual(guestLinkEnd(confirmed, endsAt), {
      ending: { day: Temporal.PlainDate.from('2026-12-01'), reason: 'past' },
      status: 'ended',
    })
  })

  it('holds a cancelled meeting’s links 14 days after the cancellation, whatever its dates', () => {
    let cancelled = { ...meeting('cancelled', ['2027-02-01T18:00']), cancelledAt: BEFORE }
    let endsAt = Temporal.Instant.from('2026-12-04T08:00:00Z')
    let day = (count: number) => BEFORE.add({ hours: 24 * count })
    assert.deepEqual(guestLinkEnd(cancelled, day(13)), { endsAt, status: 'open' })
    for (let at of [endsAt, day(15)]) {
      assert.deepEqual(guestLinkEnd(cancelled, at), {
        ending: { reason: 'cancelled' },
        status: 'ended',
      })
    }
  })

  it('leaves the links ended of a meeting the app cancelled by itself', () => {
    let abandoned = {
      ...meeting('cancelled', ['2026-11-05T18:00']),
      cancelledAt: BEFORE,
      isAbandoned: true,
    }
    assert.deepEqual(guestLinkEnd(abandoned, BEFORE), {
      ending: { reason: 'cancelled' },
      status: 'ended',
    })
  })

  it('ends a past meeting’s links at once', () => {
    assert.deepEqual(guestLinkEnd(meeting('past', ['2026-12-01T18:00']), BEFORE), {
      ending: { day: Temporal.PlainDate.from('2026-12-01'), reason: 'past' },
      status: 'ended',
    })
  })

  it('takes the end of the deadline for a meeting without a date', () => {
    assert.deepEqual(guestLinkEnd(meeting('voting', []), BEFORE), {
      // 28 Nov 00:00 in Prague, plus 14 days.
      endsAt: Temporal.Instant.from('2026-12-11T23:00:00Z'),
      status: 'open',
    })
  })
})
