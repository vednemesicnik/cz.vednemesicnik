import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { emailShapeMessage, INVALID_EMAIL_MESSAGE, MISSING_AT_MESSAGE } from './email-address.ts'

describe('the shape of an address', () => {
  it('says a missing @ apart from any other mistake', () => {
    assert.equal(emailShapeMessage('eva.external.test'), MISSING_AT_MESSAGE)
    assert.equal(emailShapeMessage('eva@external'), INVALID_EMAIL_MESSAGE)
    assert.equal(emailShapeMessage('eva@external.test'), null)
  })

  it('refuses one over 254 characters, a very long one at once', () => {
    let ending = '@external.test'
    assert.equal(emailShapeMessage('e'.repeat(254 - ending.length) + ending), null)
    assert.equal(emailShapeMessage('e'.repeat(255 - ending.length) + ending), INVALID_EMAIL_MESSAGE)

    let start = performance.now()
    assert.equal(emailShapeMessage(`e@${'.'.repeat(1_000_000)}@`), INVALID_EMAIL_MESSAGE)
    assert.ok(performance.now() - start < 1000)
  })
})
