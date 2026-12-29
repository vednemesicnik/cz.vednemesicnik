import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { readIssuingParty } from './issuing-party.ts'
import { sheetCells, sheetsOf } from './test-sheets.ts'

describe('the association of the spreadsheet', () => {
  let { rows } = sheetsOf(sheetCells()).Nastavení

  it('is read as the side the documents were issued from', () => {
    let { issuer, problems } = readIssuingParty(rows)

    assert.deepEqual(problems, [])
    assert.equal(issuer.supplier.name, 'Příkladný spolek, z. s.')
    assert.equal(issuer.supplier.iban, 'CZ0000000000001000000001')
    assert.equal(issuer.vatNote, 'Nejsme plátci DPH.')
    assert.equal(issuer.signature, null)
  })

  it('may leave a value empty, but not out', () => {
    let changed = rows
      .filter(({ cells }) => cells['Klíč'] !== 'supplier.iban')
      .map((row) => ({ ...row, cells: { ...row.cells, Hodnota: '' } }))

    assert.deepEqual(readIssuingParty(changed).problems, [
      { column: 'Klíč', message: 'supplier.iban is missing.', sheet: 'Nastavení' },
    ])
  })
})
