import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { readCompanyNumber } from './company-number.ts'

describe('a donor’s company number', () => {
  it('reads eight digits that fit together, spaced or not', () => {
    assert.deepEqual(readCompanyNumber('12345679'), { number: '12345679', ok: true })
    assert.deepEqual(readCompanyNumber(' 123 45 679 '), { number: '12345679', ok: true })
  })

  it('tells a wrong digit from what is no number', () => {
    assert.deepEqual(readCompanyNumber('12345678'), { ok: false, problem: 'digits' })
    for (let typed of ['', '1234567', '123456790', 'CZ12345679']) {
      assert.deepEqual(readCompanyNumber(typed), { ok: false, problem: 'format' }, typed)
    }
  })
})
