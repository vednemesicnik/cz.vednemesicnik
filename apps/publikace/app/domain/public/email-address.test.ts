import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { emailShapeMessage, INVALID_EMAIL_MESSAGE, MISSING_AT_MESSAGE } from './email-address.ts'

describe('the shape of an address', () => {
  it('says a missing @ apart from any other mistake', () => {
    assert.equal(emailShapeMessage('eva.external.test'), MISSING_AT_MESSAGE)
    assert.equal(emailShapeMessage('eva@external'), INVALID_EMAIL_MESSAGE)
    assert.equal(emailShapeMessage('eva@external.test'), null)
  })

  it('refuses one that is too long', () => {
    assert.equal(emailShapeMessage(`${'e'.repeat(254)}@external.test`), INVALID_EMAIL_MESSAGE)
  })
})
