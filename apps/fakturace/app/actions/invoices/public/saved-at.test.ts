import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { msUntilMidnight, savedLabel } from './saved-at.ts'

/* Local wall-clock strings on both sides of every comparison, so the suite reads the same in
   Prague and in CI: `new Date` parses one without an offset as local, the formatter renders it
   back in the same zone, and the calendar comparison never leaves it. */
function at(value: string): Date {
  return new Date(value)
}

describe('the koncept head readout', () => {
  it('says the clock alone while the write is still today', () => {
    assert.equal(savedLabel('2026-09-19T14:22:00', at('2026-09-19T14:22:30')), 'Uloženo 14:22')
  })

  it('writes a single-digit hour unpadded, as cs-CZ does', () => {
    /* `5e`: *„aplikace píše čas podle cs-CZ, tedy 9:05, ne 09:05"*. `hour: '2-digit'` gets that
       answer from `Temporal` and the opposite one from `Intl.DateTimeFormat` over a `Date`, which
       is the only shape the browser has — so the spelling is a decision, not a default. */
    assert.equal(savedLabel('2026-09-19T09:05:00', at('2026-09-19T10:00:00')), 'Uloženo 9:05')
  })

  it('puts the day in front once the write is not from today', () => {
    /* The sitting held open across midnight, which is the case the whole rule exists for. */
    assert.equal(
      savedLabel('2026-09-18T23:55:00', at('2026-09-19T00:10:00')),
      'Uloženo 18. 9. 23:55',
    )
  })

  it('takes the calendar boundary, not a day of elapsed time', () => {
    /* Fifteen minutes old and already yesterday; twenty-three hours old and still today. */
    assert.equal(
      savedLabel('2026-09-18T23:55:00', at('2026-09-19T00:10:00')),
      'Uloženo 18. 9. 23:55',
    )
    assert.equal(savedLabel('2026-09-19T00:10:00', at('2026-09-19T23:55:00')), 'Uloženo 0:10')
  })

  it('never writes the year, not even across one', () => {
    /* `5e`: *„rok se nepíše ani po půlnoci Silvestra"*. */
    assert.equal(
      savedLabel('2025-12-31T23:55:00', at('2026-01-01T00:10:00')),
      'Uloženo 31. 12. 23:55',
    )
  })
})

describe('the wait for midnight', () => {
  it('measures to the next calendar boundary', () => {
    assert.equal(msUntilMidnight(at('2026-09-19T23:00:00')), 60 * 60 * 1000)
    assert.equal(msUntilMidnight(at('2026-09-19T00:00:00')), 24 * 60 * 60 * 1000)
  })

  it('never returns zero, so the timer cannot spin', () => {
    /* A moment on the boundary itself is the next day's midnight away, not this one's. */
    assert.ok(msUntilMidnight(at('2026-09-19T00:00:00')) > 0)
    assert.ok(msUntilMidnight(at('2026-09-19T23:59:59.999')) > 0)
  })
})
