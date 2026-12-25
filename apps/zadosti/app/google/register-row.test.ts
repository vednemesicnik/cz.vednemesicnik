import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { REGISTER_COLUMNS, type RegisterEntry, registerRow } from './register-row.ts'

const ENTRY: RegisterEntry = {
  address: '=HYPERLINK("https://external.test")',
  applicationCode: 'VDM-ABCD-EF',
  birthDate: '2009-05-14',
  decidedOn: Temporal.PlainDate.from('2026-12-12'),
  email: 'adam.rezek@external.test',
  fileId: 'fake-file',
  firstName: 'Adam',
  isMinor: true,
  lastName: 'Řezek',
  phone: '+420 604 123 456',
  sentAt: Temporal.Instant.from('2026-11-02T11:00:00Z'),
}

describe('a row of the members’ sheet', () => {
  it('writes what an applicant typed as a text, never a formula', () => {
    let [address, phone] = registerRow(['Adresa', 'Telefon'], ENTRY)
    assert.deepEqual(address?.userEnteredValue, { stringValue: ENTRY.address })
    assert.deepEqual(phone?.userEnteredValue, { stringValue: ENTRY.phone })
  })

  it('writes days as the sheet counts them, in Prague', () => {
    let [sent, decided] = registerRow(['Datum podání', 'Schváleno dne'], ENTRY)
    assert.deepEqual(sent?.userEnteredValue, { numberValue: 46_328.5 })
    assert.deepEqual(decided?.userEnteredValue, { numberValue: 46_368 })
  })

  it('follows the sheet’s own order and leaves a column it does not know empty', () => {
    let row = registerRow(['Poznámka', 'Příjmení', 'Jméno'], ENTRY)
    assert.deepEqual(
      row.map(({ userEnteredValue }) => userEnteredValue),
      [undefined, { stringValue: 'Řezek' }, { stringValue: 'Adam' }],
    )
  })

  it('fills every column it asks for', () => {
    for (let [index, cell] of registerRow(REGISTER_COLUMNS, ENTRY).entries()) {
      assert.notEqual(cell.userEnteredValue, undefined, REGISTER_COLUMNS[index])
    }
  })
})
