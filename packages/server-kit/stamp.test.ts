import { describe, it } from 'remix/test'

import * as assert from './assert.ts'
import { optionalInstant, parseStamp, stamp } from './stamp.ts'

describe('stamps', () => {
  it('write an instant at a fixed width and read it back', () => {
    let instant = Temporal.Instant.from('2026-11-17T08:12:00Z')
    assert.equal(stamp(instant), '2026-11-17T08:12:00.000Z')
    assert.ok(parseStamp(stamp(instant))?.equals(instant))
  })

  it('read nothing from what is not a stamp', () => {
    for (let value of [undefined, null, 42, '', 'yesterday', '2026-11-17']) {
      assert.equal(parseStamp(value), null)
    }
  })

  it('read a missing stored time as none, and refuse one that is broken', () => {
    assert.equal(optionalInstant(null), null)
    assert.ok(
      optionalInstant('2026-11-17T08:12:00.000Z')?.equals(
        Temporal.Instant.from('2026-11-17T08:12:00Z'),
      ),
    )
    assert.throws(() => optionalInstant('yesterday'), RangeError)
  })
})
