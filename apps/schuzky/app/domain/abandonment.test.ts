import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { cancelsOn, warnsOn } from './abandonment.ts'

function meeting(starts: string[], durationMinutes = 90) {
  return {
    deadline: Temporal.PlainDate.from('2026-11-27'),
    durationMinutes,
    slots: starts.map((start, index) => ({
      id: String(index + 1),
      startsAt: Temporal.PlainDateTime.from(start),
    })),
  }
}

describe('when an unconfirmed meeting is given up', () => {
  it('warns 14 days after the latest proposed date and cancels the day after', () => {
    let december = meeting(['2026-12-08T18:00', '2026-12-01T18:00'])
    assert.deepEqual(warnsOn(december), Temporal.PlainDate.from('2026-12-22'))
    assert.deepEqual(cancelsOn(december), Temporal.PlainDate.from('2026-12-23'))
  })

  it('counts from the day the date ends, also past midnight', () => {
    let late = meeting(['2026-12-08T23:00'], 120)
    assert.deepEqual(cancelsOn(late), Temporal.PlainDate.from('2026-12-24'))
  })
})
