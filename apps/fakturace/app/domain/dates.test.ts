import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  daysBetween,
  formatDate,
  formatDateTime,
  parseIsoDate,
  toCompactDate,
  today,
} from './dates.ts'

describe('parseIsoDate', () => {
  it('parses what <input type="date"> submits', () => {
    let date = parseIsoDate('2026-08-05')

    assert.notEqual(date, null)
    assert.equal(date?.toString(), '2026-08-05')
  })

  it('tolerates surrounding whitespace', () => {
    assert.equal(parseIsoDate(' 2026-08-05 ')?.toString(), '2026-08-05')
  })

  it('rejects a day that does not exist instead of rolling it over', () => {
    // `new Date(2026, 1, 30)` would quietly become 2 March.
    assert.equal(parseIsoDate('2026-02-30'), null)
    assert.equal(parseIsoDate('2026-13-01'), null)
    assert.equal(parseIsoDate('2025-02-29'), null)
  })

  it('accepts a real leap day', () => {
    assert.equal(parseIsoDate('2028-02-29')?.toString(), '2028-02-29')
  })

  it('rejects malformed input', () => {
    for (let value of ['', '5. 8. 2026', '2026/08/05', 'abc']) {
      assert.equal(parseIsoDate(value), null, `expected null for ${JSON.stringify(value)}`)
    }
  })
})

describe('toCompactDate', () => {
  it('produces the yyyyMMdd a SPAYD DT field needs', () => {
    assert.equal(toCompactDate(Temporal.PlainDate.from('2026-08-10')), '20260810')
    assert.equal(toCompactDate(Temporal.PlainDate.from('2026-01-01')), '20260101')
  })
})

describe('formatDate', () => {
  it('formats cs-CZ', () => {
    assert.equal(formatDate(Temporal.PlainDate.from('2026-08-05')), '5. 8. 2026')
    assert.equal(formatDate(Temporal.PlainDate.from('2026-12-31')), '31. 12. 2026')
  })
})

describe('daysBetween', () => {
  it('counts whole days', () => {
    assert.equal(
      daysBetween(Temporal.PlainDate.from('2026-08-01'), Temporal.PlainDate.from('2026-08-31')),
      30,
    )
  })

  it('crosses a year boundary', () => {
    assert.equal(
      daysBetween(Temporal.PlainDate.from('2026-12-20'), Temporal.PlainDate.from('2027-01-19')),
      30,
    )
  })

  it('goes negative when the second date is earlier', () => {
    assert.equal(
      daysBetween(Temporal.PlainDate.from('2026-08-10'), Temporal.PlainDate.from('2026-08-05')),
      -5,
    )
  })

  /*
   * The Apps Script version has to round this division because a DST day is 23 or
   * 25 hours long, and truncating would report a one-day term as zero days twice a
   * year. `PlainDate` has no time component at all, so the arithmetic is exact —
   * this test guards the property rather than a workaround.
   */
  it('is unaffected by daylight saving transitions', () => {
    // Central European DST in 2026: forward 29 March, back 25 October.
    assert.equal(
      daysBetween(Temporal.PlainDate.from('2026-03-28'), Temporal.PlainDate.from('2026-03-30')),
      2,
    )
    assert.equal(
      daysBetween(Temporal.PlainDate.from('2026-10-24'), Temporal.PlainDate.from('2026-10-26')),
      2,
    )
  })

  it('spans a leap year correctly', () => {
    assert.equal(
      daysBetween(Temporal.PlainDate.from('2028-02-28'), Temporal.PlainDate.from('2028-03-01')),
      2,
    )
  })
})

describe('today', () => {
  it('returns a calendar day', () => {
    let result = today()

    assert.ok(result instanceof Temporal.PlainDate)
    assert.match(result.toString(), /^\d{4}-\d{2}-\d{2}$/)
  })
})

/*
 * The comma between the date and the time. CLDR does not put one there for `cs` — it gives
 * one to `en-GB`, whose date is an unbroken block and needs it least — so this is the app
 * asserting over an incomplete record, and it is worth pinning as a value rather than as a
 * shape.
 */
describe('formatDateTime', () => {
  it('separates the date from the time with a comma', () => {
    assert.equal(
      formatDateTime(Temporal.PlainDateTime.from('2026-08-15T17:05')),
      '15. 8. 2026, 17:05',
    )
  })

  it('leaves the hour unpadded, because Czech does', () => {
    assert.equal(
      formatDateTime(Temporal.PlainDateTime.from('2026-08-15T08:41')),
      '15. 8. 2026, 8:41',
    )
  })

  /*
   * The regression that composing from parts exists to prevent: asking `toLocaleString` for
   * a date and a time together returns them already joined, so a comma added to that would
   * double the moment CLDR gained one of its own.
   */
  it('never writes two separators', () => {
    for (let value of ['2026-08-15T17:05', '2026-01-01T00:00', '2026-12-31T23:59']) {
      let stamp = formatDateTime(Temporal.PlainDateTime.from(value))

      assert.doesNotMatch(stamp, /,,/)
      assert.equal(stamp.split(',').length, 2, `expected exactly one comma in ${stamp}`)
    }
  })
})
