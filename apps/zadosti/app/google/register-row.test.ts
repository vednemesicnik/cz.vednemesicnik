import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { REGISTER_COLUMNS, type RegisterEntry, registerRow } from './register-row.ts'

const ENTRY: RegisterEntry = {
  address: '=HYPERLINK("https://external.test")',
  birthDate: '2009-05-14',
  decidedOn: Temporal.PlainDate.from('2026-12-12'),
  email: 'adam.rezek@external.test',
  fileId: 'fake-file',
  firstName: 'Adam',
  lastName: 'Řezek',
  phone: '+420 604 123 456',
}

describe('a row of the members’ sheet', () => {
  it('writes what an applicant typed as a text, never a formula', () => {
    let [address, phone] = registerRow(['Adresa', 'Telefon'], ENTRY)
    assert.deepEqual(address?.userEnteredValue, { stringValue: ENTRY.address })
    assert.deepEqual(phone?.userEnteredValue, { stringValue: '+420604123456' })
  })

  it('writes a phone without spaces and with its country code, and none as an empty text', () => {
    for (let [phone, written] of [
      ['604 123 456', '+420604123456'],
      ['00421 905 123 456', '+421905123456'],
      ['', ''],
    ] as const) {
      let [cell] = registerRow(['Telefon'], { ...ENTRY, phone })
      assert.deepEqual(cell?.userEnteredValue, { stringValue: written })
    }
  })

  it('writes days as the sheet counts them', () => {
    let [born, admitted] = registerRow(['Datum narození', 'Člen od'], ENTRY)
    assert.deepEqual(born?.userEnteredValue, { numberValue: 39_947 })
    assert.deepEqual(admitted?.userEnteredValue, { numberValue: 46_368 })
  })

  it('follows the sheet’s own order and leaves a person’s columns empty', () => {
    let row = registerRow(['Členství ukončeno', 'Příjmení', 'Poznámka', 'Jméno'], ENTRY)
    assert.deepEqual(
      row.map(({ userEnteredValue }) => userEnteredValue),
      [undefined, { stringValue: 'Řezek' }, undefined, { stringValue: 'Adam' }],
    )
  })

  it('fills every column it asks for', () => {
    for (let [index, cell] of registerRow(REGISTER_COLUMNS, ENTRY).entries()) {
      assert.notEqual(cell.userEnteredValue, undefined, REGISTER_COLUMNS[index])
    }
  })
})
