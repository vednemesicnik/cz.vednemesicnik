import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { isEmailShaped } from './email-shape.ts'

describe('isEmailShaped', () => {
  it('wants one @, a dot after it and no whitespace', () => {
    assert.equal(isEmailShaped('eva@external.test'), true)
    assert.equal(isEmailShaped('eva.external.test'), false)
    assert.equal(isEmailShaped('eva@external'), false)
    assert.equal(isEmailShaped('eva@jana@external.test'), false)
    assert.equal(isEmailShaped('eva @external.test'), false)
  })

  it('takes one of 254 characters and refuses a longer one', () => {
    let ending = '@external.test'
    assert.equal(isEmailShaped('e'.repeat(254 - ending.length) + ending), true)
    assert.equal(isEmailShaped('e'.repeat(255 - ending.length) + ending), false)
  })
})
