import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  contributionsSince,
  roundAfter,
  roundAfterAnswer,
  roundBefore,
  roundBegunBy,
  roundToAskIn,
} from './activity-round.ts'

const date = (value: string) => Temporal.PlainDate.from(value)

function issue(startedAt: string, closedAt: string | null) {
  return {
    closedAt: closedAt === null ? null : Temporal.Instant.from(closedAt),
    startedAt: Temporal.Instant.from(startedAt),
  }
}

function since(...issues: ReturnType<typeof issue>[]): string {
  return contributionsSince(date('2027-09-01'), issues).toString()
}

describe('the rounds of the activity question', () => {
  it('follow one another half a year apart, never before the first one the app asks in', () => {
    assert.equal(roundAfter(date('2027-09-01')).toString(), '2028-03-01')
    assert.equal(roundAfter(date('2028-03-01')).toString(), '2028-09-01')
    assert.equal(roundAfter(date('2026-09-01')).toString(), '2027-09-01')
  })

  it('ask again whoever answered only in the one after the next', () => {
    assert.equal(roundAfterAnswer(date('2027-09-01')).toString(), '2028-09-01')
    assert.equal(roundAfterAnswer(date('2028-03-01')).toString(), '2029-03-01')
  })

  it('begin on 1 March and on 1 September', () => {
    for (let [today, begun, before] of [
      ['2028-02-29', '2027-09-01', '2027-03-01'],
      ['2028-03-01', '2028-03-01', '2027-09-01'],
      ['2028-08-31', '2028-03-01', '2027-09-01'],
      ['2028-09-01', '2028-09-01', '2028-03-01'],
      ['2028-12-31', '2028-09-01', '2028-03-01'],
    ] as const) {
      assert.equal(roundBegunBy(date(today)).toString(), begun, today)
      assert.equal(roundBefore(date(begun)).toString(), before, today)
    }
  })

  it('ask only in the month they begin in, for the first time in September 2027', () => {
    for (let [today, asked] of [
      ['2027-03-01', undefined],
      ['2027-08-31', undefined],
      ['2027-09-01', '2027-09-01'],
      ['2027-09-30', '2027-09-01'],
      ['2027-10-01', undefined],
      ['2028-02-29', undefined],
      ['2028-03-31', '2028-03-01'],
      ['2028-04-01', undefined],
    ] as const) {
      assert.equal(roundToAskIn(date(today))?.toString(), asked, today)
    }
  })
})

describe('the first day whose contribution counts in a round', () => {
  it('is the day the preparation of the issue closed last before the round began', () => {
    let winter = issue('2026-11-20T09:00:00Z', '2027-02-10T09:00:00Z')
    let spring = issue('2027-02-15T09:00:00Z', '2027-05-20T09:00:00Z')
    assert.equal(since(spring, winter), '2027-02-15')
    /* The order they were closed in decides, not the one they were started in. */
    assert.equal(since(spring, issue('2026-11-20T09:00:00Z', '2027-06-10T09:00:00Z')), '2026-11-20')
    assert.equal(since(winter, issue('2027-03-01T09:00:00Z', null)), '2026-11-20')
    assert.equal(since(issue('2027-07-20T09:00:00Z', '2027-08-20T09:00:00Z')), '2027-07-20')
  })

  it('reads both days in Prague, and leaves out an issue closed once the round began', () => {
    let winter = issue('2026-11-20T23:30:00Z', '2027-02-10T09:00:00Z')
    assert.equal(since(winter), '2026-11-21')
    assert.equal(since(winter, issue('2027-03-01T09:00:00Z', '2027-08-31T21:30:00Z')), '2027-03-01')
    assert.equal(since(winter, issue('2027-03-01T09:00:00Z', '2027-08-31T22:30:00Z')), '2026-11-21')
  })

  it('is a year before the round when no issue was closed within that year', () => {
    assert.equal(since(), '2026-09-01')
    assert.equal(since(issue('2027-03-01T09:00:00Z', null)), '2026-09-01')
    assert.equal(since(issue('2026-03-01T09:00:00Z', '2026-08-31T21:30:00Z')), '2026-09-01')
    /* Closed on the first day of the year, however long it was prepared. */
    assert.equal(since(issue('2026-03-01T09:00:00Z', '2026-08-31T22:30:00Z')), '2026-03-01')
  })
})
