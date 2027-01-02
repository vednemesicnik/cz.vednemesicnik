import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type Arrangement,
  arrangementChange,
  type GuestNews,
  guestNews,
  type Standing,
  type ToldNews,
} from './guest-news.ts'

const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')

function arrangement(start: string, place = 'Klubovna'): Arrangement {
  let startsAt = Temporal.PlainDateTime.from(start)
  return { endsAt: startsAt.add({ minutes: 90 }), place, startsAt }
}

const FIRST = arrangement('2026-12-08T18:00')
const SECOND = arrangement('2026-12-09T18:00')

let confirmed = (now: Arrangement): Standing => ({ arrangement: now, kind: 'confirmed' })

let told = (
  now: Arrangement,
  isHeard = true,
  kind: 'date-confirmed' | 'meeting-changed' = 'date-confirmed',
): ToldNews => ({ arrangement: now, isHeard, kind })

let dropped = (isHeard = true): ToldNews => ({ date: FIRST, isHeard, kind: 'date-dropped' })

/** What `news` is, and the dates in it, in a form a failed test can print. */
function shown(news: GuestNews | null): string | null {
  if (news === null) return null
  let dateOf = ({ startsAt }: { startsAt: Temporal.PlainDateTime }) => startsAt.toString()
  if (news.kind === 'meeting-changed') {
    return `${news.kind} ${dateOf(news.before)} > ${dateOf(news.arrangement)}`
  }
  return `${news.kind} ${dateOf('arrangement' in news ? news.arrangement : news.date)}`
}

describe('what a guest is told of a confirmed meeting', () => {
  it('is the date, for one who knows none or was told that it fell', () => {
    for (let heard of [[], [dropped(), told(FIRST)], [told(FIRST, false)]]) {
      assert.equal(
        shown(guestNews(confirmed(FIRST), heard, AT)),
        'date-confirmed 2026-12-08T18:00:00',
      )
    }
  })

  it('is the difference from what they heard last, once for changes that met', () => {
    assert.equal(
      shown(guestNews(confirmed(SECOND), [told(FIRST)], AT)),
      'meeting-changed 2026-12-08T18:00:00 > 2026-12-09T18:00:00',
    )
    let elsewhere = arrangement('2026-12-08T18:00', 'Kavárna')
    assert.equal(guestNews(confirmed(elsewhere), [told(FIRST)], AT)?.kind, 'meeting-changed')
  })

  it('is nothing when a change was taken back before an e-mail left', () => {
    assert.equal(guestNews(confirmed(FIRST), [told(FIRST)], AT), null)
  })

  it('counts from an e-mail that failed once the change in it is taken back', () => {
    let heard = [told(SECOND, false, 'meeting-changed'), told(FIRST)]
    assert.equal(
      shown(guestNews(confirmed(FIRST), heard, AT)),
      'meeting-changed 2026-12-09T18:00:00 > 2026-12-08T18:00:00',
    )
    let third = arrangement('2026-12-10T18:00')
    assert.equal(
      shown(guestNews(confirmed(third), heard, AT)),
      'meeting-changed 2026-12-08T18:00:00 > 2026-12-10T18:00:00',
    )
  })

  it('counts from any failed e-mail that says otherwise, not from the newest alone', () => {
    let heard = [told(FIRST, false), told(SECOND, false, 'meeting-changed'), told(FIRST)]
    assert.equal(
      shown(guestNews(confirmed(FIRST), heard, AT)),
      'meeting-changed 2026-12-09T18:00:00 > 2026-12-08T18:00:00',
    )
    assert.equal(guestNews(confirmed(FIRST), [told(FIRST, false), told(FIRST)], AT), null)
  })

  it('is nothing once the meeting is over', () => {
    let end = Temporal.Instant.from('2026-12-08T18:30:00Z')
    assert.equal(guestNews(confirmed(FIRST), [], end), null)
    assert.notEqual(guestNews(confirmed(FIRST), [], end.subtract({ seconds: 1 })), null)
  })
})

describe('what a guest is told of a date that fell', () => {
  let open: Standing = { date: SECOND, kind: 'open' }

  it('is the date they heard last, or the deleted one for a guest never told any', () => {
    assert.equal(shown(guestNews(open, [told(FIRST)], AT)), 'date-dropped 2026-12-08T18:00:00')
    assert.equal(shown(guestNews(open, [], AT)), 'date-dropped 2026-12-09T18:00:00')
  })

  it('is the deleted date once the one they heard last is over', () => {
    let between = Temporal.Instant.from('2026-12-09T09:00:00Z')
    assert.equal(
      shown(guestNews(open, [told(SECOND, false, 'meeting-changed'), told(FIRST)], between)),
      'date-dropped 2026-12-09T18:00:00',
    )
  })

  it('is nothing twice, nor for a meeting that had no date', () => {
    assert.equal(guestNews(open, [dropped(), told(FIRST)], AT), null)
    assert.equal(guestNews({ date: null, kind: 'open' }, [], AT), null)
  })
})

describe('what a guest is told of a cancellation', () => {
  let cancelled: Standing = { date: FIRST, kind: 'cancelled' }

  it('is the date, unless they heard of it, the meeting had none or it is over', () => {
    assert.equal(shown(guestNews(cancelled, [told(FIRST)], AT)), 'cancellation 2026-12-08T18:00:00')
    assert.equal(guestNews(cancelled, [{ isHeard: true, kind: 'cancellation' }], AT), null)
    assert.equal(guestNews({ date: null, kind: 'cancelled' }, [], AT), null)
    assert.equal(guestNews(cancelled, [], Temporal.Instant.from('2026-12-09T09:00:00Z')), null)
  })
})

describe('the change of an arrangement', () => {
  it('tells a new date, and a place that is kept, new or dropped', () => {
    let without = arrangement('2026-12-08T18:00', '')
    assert.deepEqual(arrangementChange(FIRST, SECOND), { isDateNew: true, place: 'kept' })
    assert.deepEqual(arrangementChange(without, FIRST), { isDateNew: false, place: 'new' })
    assert.deepEqual(arrangementChange(FIRST, without), { isDateNew: false, place: 'dropped' })
    assert.deepEqual(arrangementChange(FIRST, FIRST), { isDateNew: false, place: 'kept' })
  })
})
