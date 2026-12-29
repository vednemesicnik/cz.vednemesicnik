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
            sizeBytes: 23,
          },
        ],
      ],
    )
  })

  it('refuse the import when one is gone, unreachable or damaged', async () => {
    let { pdf } = createDrive(['soubor-2027001'])
    let messageOf = async (reader: typeof pdf) =>
      (await readFiledDocuments(invoices, reader, [])).problems.map(describeFinding)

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

  it('are asked for again when one does not come at once', async () => {
    let { pdf } = createDrive()
    let failures = 2
    let blinking: typeof pdf = {
      async fetchPdf(fileId) {
        failures -= 1
        return failures >= 0 ? gasFailure('unreachable') : pdf.fetchPdf(fileId)
      },
    }
    let { documents, problems } = await readFiledDocuments(invoices, blinking, [0, 0])

    assert.deepEqual([documents.size, problems], [1, []])
  })

  it('are left alone once the service refuses, or three in a row do not come', async () => {
    let askedUntil = async (error: string) => {
      let asked = 0
      let failing: Parameters<typeof readFiledDocuments>[1] = {
        async fetchPdf() {
          asked += 1
          return gasFailure(error)
        },
      }
      let many = Array.from({ length: 9 }, () => invoices[0]!)
      let { problems } = await readFiledDocuments(many, failing, [])
      assert.equal(problems.at(-1)?.message, 'the service of the PDFs fails, the rest is unread.')
      return asked
    }

    assert.equal(await askedUntil('unauthorized'), 1)
    assert.equal(await askedUntil('unreachable'), 3)
  })

  it('refuse the import when a file is not a PDF', async () => {
    let page: Parameters<typeof readFiledDocuments>[1] = {
      async fetchPdf(fileId) {
        let answer = await createDrive().pdf.fetchPdf(fileId)
        let bytes = Buffer.from('<html>')
        let sha256 = createHash('sha256').update(bytes).digest('hex')
        return answer.ok ? { ...answer, bytes: bytes.toString('base64'), sha256 } : answer
      },
    }
    let { problems } = await readFiledDocuments(invoices, page)

    let named: typeof page = {
      async fetchPdf(fileId) {
        let answer = await createDrive().pdf.fetchPdf(fileId)
        return answer.ok ? { ...answer, name: 'Faktura 2027001.html' } : answer
      },
    }
    problems.push(...(await readFiledDocuments(invoices, named)).problems)

    assert.deepEqual(problems.map(describeFinding), [
      'Faktury, row 2, ID souboru: the file is not a PDF.',
      'Faktury, row 2, ID souboru: the file is not a PDF.',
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
