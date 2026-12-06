import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { parseStamp, stamp } from './stamp.ts'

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
})
