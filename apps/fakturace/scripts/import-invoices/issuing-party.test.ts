import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { describeFinding } from './finding.ts'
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

  it('is refused without what an invoice cannot be issued without', () => {
    let changed = rows
      .filter(({ cells }) => cells['Klíč'] !== 'supplier.name')
      .map((row) =>
        ['invoice.footer', 'supplier.iban'].includes(row.cells['Klíč'] ?? '')
          ? { ...row, cells: { ...row.cells, Hodnota: '' } }
          : row,
      )

    assert.deepEqual(readIssuingParty([...changed, rows[0]!]).problems.map(describeFinding), [
      'Nastavení, Klíč: invoice.footer is there more than once.',
      'Nastavení, Klíč: supplier.iban has no value.',
      'Nastavení, Klíč: supplier.name is missing.',
    ])
  })
})
