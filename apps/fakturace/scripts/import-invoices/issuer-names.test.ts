import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { describeFinding } from './finding.ts'
import { readInvoiceRecords } from './invoice-records.ts'
import { findUnnamedIssuers, readIssuerNames } from './issuer-names.ts'
import { EDITOR_ACCOUNT, invoiceCells, itemCells, sheetCells, sheetsOf } from './test-sheets.ts'

describe('the names of those who issued the invoices', () => {
  let numbers = ['2027001', '2027002', '2027003']
  let sheets = sheetsOf(
    sheetCells({
      Faktury: numbers.map((number, index) =>
        invoiceCells(number, index === 2 ? { Vystavil: '' } : {}),
      ),
      Položky: numbers.map((number) => itemCells(number)),
    }),
  )
  let { invoices } = readInvoiceRecords(sheets.Faktury.rows, sheets.Položky.rows)

  it('are given by the address, or by none for an empty cell', () => {
    let names = readIssuerNames([`${EDITOR_ACCOUNT.toUpperCase()}=Eva Vzorová`, '=Petr Vzorový'])

    assert.deepEqual(findUnnamedIssuers(invoices, names), [])
  })

  it('are asked for once for every account', () => {
    assert.deepEqual(findUnnamedIssuers(invoices, new Map()).map(describeFinding), [
      'Faktury, row 2, Vystavil: nobody is known by this account, name them with --issuer "address=Name". The same holds for 1 more.',
      'Faktury, row 4, Vystavil: nobody is known by this account, name them with --issuer "=Name".',
    ])
  })

  it('are refused without a name', () => {
    for (let option of ['eva.vzorova@vednemesicnik.test', 'eva.vzorova@vednemesicnik.test= ']) {
      assert.throws(() => readIssuerNames([option]), /--issuer takes an address and a name/)
    }
  })
})
