import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { AUTHORIZATION_TTL_MS, storedPerson, UNSETTLED_RETRY_MS } from './session.server.ts'

describe('storedPerson', () => {
  it('trusts a settled answer for ten minutes from the question, and one minute when a service was silent', () => {
    let decision = {
      displayName: 'Marie Horáková',
      email: 'marie@vednemesicnik.test',
      roles: { isEditor: true, isProofreader: false },
    }
    let askedAt = Date.now() - 5000
    let settled = storedPerson({ ...decision, isSettled: true }, askedAt)
    let unsettled = storedPerson({ ...decision, isSettled: false }, askedAt)

    assert.equal(settled.decidedAt, askedAt)
    assert.equal(settled.authorizedUntil, askedAt + AUTHORIZATION_TTL_MS)
    assert.equal(unsettled.decidedAt, askedAt)
    assert.equal(unsettled.authorizedUntil, askedAt + UNSETTLED_RETRY_MS)
    assert.deepEqual(
      { isEditor: unsettled.isEditor, isProofreader: unsettled.isProofreader },
      { isEditor: true, isProofreader: false },
    )
  })
})
