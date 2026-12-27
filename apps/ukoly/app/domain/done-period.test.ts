import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { doneShownSince } from './done-period.ts'

describe('doneShownSince', () => {
  it('starts with the midnight of Prague thirty days back', () => {
    let since = doneShownSince(Temporal.PlainDate.from('2026-12-27'))
    assert.equal(since.toString(), '2026-11-26T23:00:00Z')
  })

  it('counts days, not hours, over the change to winter time', () => {
    let since = doneShownSince(Temporal.PlainDate.from('2026-11-10'))
    assert.equal(since.toString(), '2026-10-10T22:00:00Z')
  })
})
