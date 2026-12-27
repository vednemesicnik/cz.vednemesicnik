import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { deletionDay, dueBefore } from './retention.ts'

describe('how long a task and a closed board are kept', () => {
  it('counts three years in whole days in Prague', () => {
    /* 0:30 on 30 June in Prague, still the 29th in UTC. */
    let endedAt = Temporal.Instant.from('2026-06-29T22:30:00Z')
    assert.equal(deletionDay(endedAt).toString(), '2029-06-30')
    assert.equal(
      dueBefore(Temporal.PlainDate.from('2029-06-30')).toString(),
      '2026-06-30T22:00:00Z',
    )
  })

  it('is due from its deletion day on and never before, leap days included', () => {
    let first = Temporal.PlainDate.from('2024-01-01')
    for (let days = 0; days < 366 + 365 * 8; days += 1) {
      let endedOn = first.add({ days })
      for (let time of ['00:00', '23:59:59.999']) {
        let endedAt = endedOn.toZonedDateTime({ plainTime: time, timeZone: 'Europe/Prague' })
        let day = deletionDay(endedAt.toInstant())
        let isDue = (today: Temporal.PlainDate) =>
          Temporal.Instant.compare(endedAt.toInstant(), dueBefore(today)) < 0
        assert.equal(isDue(day.subtract({ days: 1 })), false, `${endedOn} ${time}, a day early`)
        assert.equal(isDue(day), true, `${endedOn} ${time}, on its day`)
      }
    }
  })
})
