import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { readSheetTable } from './sheet-table.ts'
import { csvOf, invoiceCells } from './test-sheets.ts'

describe('a list of the spreadsheet', () => {
  it('goes by the names of its columns, in any order and with others among them', () => {
    let { problems, rows } = readSheetTable('Nastavení', 'Popisek,Hodnota,Klíč\nx, 14 ,klic\n')

    assert.deepEqual(problems, [])
    assert.deepEqual(rows, [{ cells: { Hodnota: '14', Klíč: 'klic' }, row: 2 }])
  })

  it('leaves out empty rows and those with a state alone, and keeps the numbers of the rest', () => {
    let cells = [{}, { Stav: 'Neuhrazeno' }, invoiceCells('2027001')]
    let { rows } = readSheetTable('Faktury', csvOf('Faktury', cells))

    assert.deepEqual(
      rows.map(({ row }) => row),
      [4],
    )
  })

  it('is refused without a column, or with one there twice', () => {
    let { problems, rows } = readSheetTable('Nastavení', 'Klíč,Klíč\na,b\n')

    assert.deepEqual(rows, [])
    assert.deepEqual(problems, [
      { column: 'Klíč', message: 'it is there twice.', sheet: 'Nastavení' },
      { column: 'Hodnota', message: 'the column is missing.', sheet: 'Nastavení' },
    ])
  })
})
