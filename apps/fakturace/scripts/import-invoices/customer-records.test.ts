import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { readCustomerRecords } from './customer-records.ts'
import { describeFinding } from './finding.ts'
import { type Cells, customerCells, sheetCells, sheetsOf } from './test-sheets.ts'

function read(rows: Cells[]) {
  return readCustomerRecords(sheetsOf(sheetCells({ Odběratelé: rows })).Odběratelé.rows)
}

describe('the customers of the spreadsheet', () => {
  it('are read with the zeros their IČO lost', () => {
    let { customers, problems } = read([customerCells({ DIČ: 'CZ1000006', IČO: '1000006' })])

    assert.deepEqual(problems, [])
    assert.deepEqual(customers, [
      {
        email: 'hospodarka@skola11.external.test',
        party: {
          city: 'Praha 4',
          identificationNumber: '01000006',
          name: 'ZŠ Příklad 11',
          street: 'Příkladná 12',
          taxNumber: 'CZ1000006',
          zip: '000 06',
        },
        row: 2,
      },
    ])
  })

  it('are refused without a name, and with one of another row', () => {
    let { problems } = read([customerCells(), customerCells({ Název: '' }), customerCells()])

    assert.deepEqual(problems.map(describeFinding), [
      'Odběratelé, row 3, Název: it is empty.',
      'Odběratelé, row 4, Název: a row above has the same one.',
    ])
  })
})
