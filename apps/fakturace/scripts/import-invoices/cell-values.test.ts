import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { readAmount, readDay, readQuantity } from './cell-values.ts'

describe('a day of the spreadsheet', () => {
  it('is read in the forms an export writes, a time after it included', () => {
    let day = Temporal.PlainDate.from('2026-08-05')
    for (let text of [
      '5. 8. 2026',
      '5.8.2026',
      '05.08.2026',
      '5.\u00a08.\u00a02026',
      '5. 8. 2026 9:05:00',
      '2026-08-05',
      '2026-08-05 09:05',
    ]) {
      assert.deepEqual(readDay(text), day, text)
    }
  })

  it('is refused when it is not certain which one it is', () => {
    for (let text of ['', '5/8/2026', '8/5/2026', '30. 2. 2026', '5. 8. 26', '5. srpna 2026']) {
      assert.equal(readDay(text), null, text)
    }
  })
})

describe('an amount of the spreadsheet', () => {
  it('is read in hellers', () => {
    assert.equal(readAmount('1 234,50'), 123_450)
    assert.equal(readAmount('1\u00a0234,5\u00a0Kč'), 123_450)
    assert.equal(readAmount('1\u202f234.50'), 123_450)
    assert.equal(readAmount('1234'), 123_400)
    assert.equal(readAmount('0,05'), 5)
  })

  it('is refused when its separator may stand for thousands, or it is no amount', () => {
    for (let text of ['', '1,234', '1.234', '1,234.50', '-5', '10,505', '12 EUR']) {
      assert.equal(readAmount(text), null, text)
    }
  })
})

describe('a quantity of the spreadsheet', () => {
  it('is a number with a comma or a point', () => {
    assert.equal(readQuantity('2'), 2)
    assert.equal(readQuantity('1,5'), 1.5)
    assert.equal(readQuantity('0.25'), 0.25)
  })

  it('is refused when it is anything else', () => {
    for (let text of ['', 'dvě', '-1', '1,5 hod']) assert.equal(readQuantity(text), null, text)
  })
})
