import { createHash } from 'node:crypto'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { gasFailure } from '../../app/gas/signed-request.server.ts'
import { readFiledDocuments } from './filed-documents.ts'
import { describeFinding } from './finding.ts'
import { readInvoiceRecords } from './invoice-records.ts'
import {
  createDrive,
  invoiceCells,
  itemCells,
  pdfBytes,
  sheetCells,
  sheetsOf,
} from './test-sheets.ts'

let sheets = sheetsOf(
  sheetCells({
    Faktury: [invoiceCells('2027001'), invoiceCells('2027002', { 'ID souboru': '' })],
    Položky: [itemCells('2027001'), itemCells('2027002')],
  }),
)
let { invoices } = readInvoiceRecords(sheets.Faktury.rows, sheets.Položky.rows)

describe('the PDFs of the spreadsheet', () => {
  it('are read once each, for their hash, size and name', async () => {
    let { asked, pdf } = createDrive()
    let { documents, notices, problems } = await readFiledDocuments(invoices, pdf)

    assert.deepEqual([asked, notices, problems], [['soubor-2027001'], [], []])
    assert.deepEqual(
      [...documents],
      [
        [
          '2027001',
          {
            fileId: 'soubor-2027001',
            fileName: 'Faktura 2027001.pdf',
            fileUrl: 'https://drive.external.test/soubor-2027001',
            sha256: createHash('sha256').update(pdfBytes('soubor-2027001')).digest('hex'),
            sizeBytes: 18,
          },
        ],
      ],
    )
  })

  it('refuse the import when one is gone, unreachable or damaged', async () => {
    let { pdf } = createDrive(['soubor-2027001'])
    let messageOf = async (reader: typeof pdf) =>
      (await readFiledDocuments(invoices, reader)).problems.map(describeFinding)

    assert.deepEqual(await messageOf(pdf), [
      'Faktury, row 2, ID souboru: the PDF is not on Drive, or it is in the bin.',
    ])
    assert.deepEqual(await messageOf({ fetchPdf: async () => gasFailure('drive_unavailable') }), [
      'Faktury, row 2, ID souboru: the PDF could not be read (drive_unavailable), run the import again.',
    ])
    let damaged: typeof pdf = {
      async fetchPdf(fileId) {
        let answer = await createDrive().pdf.fetchPdf(fileId)
        return answer.ok ? { ...answer, bytes: '' } : answer
      },
    }
    assert.deepEqual(await messageOf(damaged), [
      'Faktury, row 2, ID souboru: the PDF came damaged, run the import again.',
    ])
  })

  it('give a notice when the file is named after another invoice', async () => {
    let renamed: Parameters<typeof readFiledDocuments>[1] = {
      async fetchPdf(fileId) {
        let answer = await createDrive().pdf.fetchPdf(fileId)
        return answer.ok ? { ...answer, name: 'Faktura 2027009.pdf' } : answer
      },
    }
    let { documents, notices } = await readFiledDocuments(invoices, renamed)

    assert.equal(documents.size, 1)
    assert.deepEqual(notices.map(describeFinding), [
      'Faktury, row 2, ID souboru: the name of the file does not have the number of the invoice.',
    ])
  })
})
