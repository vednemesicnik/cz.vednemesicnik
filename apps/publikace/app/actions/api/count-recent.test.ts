import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { countRecent } from './count-recent.ts'

const START = Temporal.Instant.from('2026-12-22T09:00:00Z')

describe('countRecent', () => {
  it('lets the cap through in the window, for each key apart, and more once it passed', () => {
    let hasRoom = countRecent(2, Temporal.Duration.from({ hours: 1 }))
    assert.equal(hasRoom('web', START), true)
    assert.equal(hasRoom('web', START.add({ minutes: 30 })), true)
    assert.equal(hasRoom('web', START.add({ minutes: 59 })), false)
    assert.equal(hasRoom('other', START.add({ minutes: 59 })), true)
    assert.equal(hasRoom('web', START.add({ minutes: 60 })), true)
    assert.equal(hasRoom('web', START.add({ minutes: 61 })), false)
  })
})
