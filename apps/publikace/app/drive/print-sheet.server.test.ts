import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { beforeEach, describe, it } from 'remix/test'

import { PRINT_SHEET_HEADERS, type PrintRow } from '../domain/print-sheet.ts'
import { createFakeDrive, type FakeDrive } from './fake-drive.server.ts'
import { createPrintSheets } from './print-sheet.server.ts'

const SHEET = 'fake-print-sheet'
const ROW: PrintRow = {
  article: '=1+1',
  author: '+420 777 000 000',
  image: { label: 'obr-01.jpg', url: 'https://drive.test/image' },
  note: '@poznámka',
  source: '-vlastní archiv',
  text: { label: '=1+1', url: 'https://drive.test/text' },
  /* 13:30 in Prague. */
  updatedAt: Temporal.Instant.from('2026-12-23T12:30:00Z'),
}

let drive: FakeDrive
let batches: { requests: Record<string, unknown>[] }[]

function write(rows: readonly PrintRow[]): Promise<void> {
  return createPrintSheets({
    accessToken: 'test-access-token',
    fetch(input, init) {
      if (String(input).includes(':batchUpdate')) batches.push(JSON.parse(String(init?.body)))
      return drive.fetch(input, init)
    },
  }).write(SHEET, rows)
}

function lists() {
  return drive.spreadsheet(SHEET)?.lists ?? []
}

describe('createPrintSheets', () => {
  beforeEach(() => {
    drive = createFakeDrive()
    batches = []
    drive.seedSpreadsheet(SHEET, 'Podklady', [{ cells: [], title: 'List 1' }])
  })

  it('writes the header, the rows, their links and the time in Prague', async () => {
    await write([ROW])
    let [list] = lists()
    assert.equal(list?.title, 'Podklady')
    assert.equal(list?.frozenRows, 1)
    assert.equal(list?.isHeaderStyled, true)
    assert.deepEqual(list?.cells[0], [...PRINT_SHEET_HEADERS])
    assert.deepEqual(list?.cells[1]?.slice(0, 6), [
      '=1+1',
      '=1+1',
      'obr-01.jpg',
      '+420 777 000 000',
      '-vlastní archiv',
      '@poznámka',
    ])
    assert.deepEqual(list?.links[1]?.slice(0, 3), [
      null,
      'https://drive.test/text',
      'https://drive.test/image',
    ])
    /* The days since 30 December 1899, and the hours of Prague as their fraction. */
    assert.ok(Math.abs(Number(list?.cells[1]?.[6]) - (46_379 + 13.5 / 24)) < 1e-6)
    assert.deepEqual(list?.dateColumns, [6])
    assert.equal(drive.spreadsheet(SHEET)?.timeZone, 'Europe/Prague')
  })

  it('writes in one batch, and nothing a person typed as a formula', async () => {
    await write([ROW])
    assert.equal(batches.length, 1)
    assert.ok(!JSON.stringify(batches).includes('formulaValue'))
    assert.ok(JSON.stringify(batches).includes('{"stringValue":"=1+1"}'))
  })

  it('clears the rows that are no longer there', async () => {
    await write([ROW, ROW, ROW])
    await write([ROW])
    assert.equal(lists()[0]?.cells.length, 2)
  })

  it('makes room for more rows than the list has', async () => {
    await write(Array.from({ length: 1200 }, () => ROW))
    assert.equal(lists()[0]?.cells.length, 1201)
  })

  it('finds its list wherever somebody moved it, and leaves the others', async () => {
    drive.seedSpreadsheet(SHEET, 'Podklady', [
      { cells: [['poznámky grafika']], title: 'Moje' },
      { cells: [], title: 'Podklady' },
    ])
    await write([ROW])
    assert.deepEqual(lists()[0]?.cells, [['poznámky grafika']])
    assert.equal(lists()[1]?.cells.length, 2)
  })

  it('throws with the status alone, since Google’s message can quote a cell', async () => {
    drive.failStep('sheets')
    let message = await write([ROW]).then(
      () => '',
      (error: unknown) => String(error),
    )
    assert.match(message, /HTTP 503$/)
  })
})
