import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { hasStartCome } from './prague-clock.ts'

describe('hasStartCome', () => {
  it('reads Prague’s clock in winter and in summer', () => {
    let winter = Date.parse('2026-12-13T17:05:30Z')
    assert.equal(hasStartCome({ day: '2026-12-13', time: '18:05' }, winter), true)
    assert.equal(hasStartCome({ day: '2026-12-13', time: '18:06' }, winter), false)
    let summer = Date.parse('2026-07-01T22:00:00Z')
    assert.equal(hasStartCome({ day: '2026-07-02', time: '00:00' }, summer), true)
    assert.equal(hasStartCome({ day: '2026-07-02', time: '00:05' }, summer), false)
  })
})
