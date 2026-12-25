import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { isMinorOn } from './age.ts'

function day(text: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(text)
}

describe('isMinorOn', () => {
  it('comes of age on the 18th birthday', () => {
    assert.equal(isMinorOn('2008-11-02', day('2026-11-01')), true)
    assert.equal(isMinorOn('2008-11-01', day('2026-11-01')), false)
  })

  it('brings somebody born on 29 February of age on 1 March', () => {
    assert.equal(isMinorOn('2008-02-29', day('2026-02-28')), true)
    assert.equal(isMinorOn('2008-02-29', day('2026-03-01')), false)
  })
})
