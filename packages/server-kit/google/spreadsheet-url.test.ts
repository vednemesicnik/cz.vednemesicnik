import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { spreadsheetUrl } from './spreadsheet-url.ts'

describe('spreadsheetUrl', () => {
  it('opens the spreadsheet', () => {
    assert.equal(spreadsheetUrl('sheet-1'), 'https://docs.google.com/spreadsheets/d/sheet-1/edit')
  })
})
