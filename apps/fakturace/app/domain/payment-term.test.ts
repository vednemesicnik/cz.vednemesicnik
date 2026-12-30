import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { readPaymentTerm } from './payment-term.ts'

describe('readPaymentTerm', () => {
  it('reads whole days from one to a year', () => {
    assert.equal(readPaymentTerm('1'), 1)
    assert.equal(readPaymentTerm('365'), 365)
  })

  it('refuses anything else', () => {
    for (let value of ['', '0', '-1', '14.5', '1e3', '366', '999999999', 'týden']) {
      assert.equal(readPaymentTerm(value), null, value)
    }
  })
})
