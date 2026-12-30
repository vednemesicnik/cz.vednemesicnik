import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { amountCell, dayCell, textCell } from './sheet-cells.ts'

describe('the cells of a sheet', () => {
  it('keep a text as it is typed, never a formula or a number', () => {
    for (let typed of ['=HYPERLINK("https://external.test")', '00012345', '']) {
      assert.deepEqual(textCell(typed), {
        userEnteredFormat: { numberFormat: { type: 'TEXT' } },
        userEnteredValue: { stringValue: typed },
      })
    }
  })

  it('count a day from the end of 1899 and an amount in its own unit', () => {
    assert.deepEqual(dayCell(Temporal.PlainDate.from('2026-12-12')).userEnteredValue, {
      numberValue: 46_368,
    })
    assert.deepEqual(amountCell(-1234.5), {
      userEnteredFormat: { numberFormat: { pattern: '#,##0.00', type: 'NUMBER' } },
      userEnteredValue: { numberValue: -1234.5 },
    })
  })
})
