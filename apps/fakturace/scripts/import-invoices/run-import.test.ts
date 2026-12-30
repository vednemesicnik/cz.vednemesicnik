import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { matchesFiledDocument } from '../../app/actions/invoices/document-filing.ts'
import { sweepBounces } from '../../app/jobs/bounces.server.ts'
import type { InvoiceRepository } from '../../app/data/invoice-repository.ts'
import {
  AUTHOR,
  customer,
  draft,
  EDITOR,
  emptyState,
  plan,
} from '../../app/data/test-data.server.ts'
import { openTestStore } from '../../app/data/test-repository.server.ts'
import type { InvoicePdf } from '../../app/gas/invoice-pdf.server.ts'
import { fileMissingDocuments, runRecurrenceTick } from '../../app/jobs/standing-orders.server.ts'
import { describeFinding } from './finding.ts'
import { type ImportReport, type ImportRequest, runImport } from './run-import.ts'
import {
  createDrive,
  customerCells,
  EDITOR_ACCOUNT,
  EDITOR_NAME,
  invoiceCells,
  itemCells,
  pdfBytes,
  type SheetCells,
  sheetCells,
  sheetsOf,
} from './test-sheets.ts'
import { namedAuthor } from '../../app/domain/person.ts'

const AT = Temporal.PlainDateTime.from('2027-02-01T09:30')

/** An empty Fakturace and a way to import the made-up spreadsheet into it. */
async function openImport() {
  let store = await openTestStore(emptyState())
  let calls = { copies: 0 }

  let importSheets = (
    lists: Partial<SheetCells> = {},
    overrides: Partial<ImportRequest> = {},
  ): Promise<ImportReport> =>
    runImport({
      at: AT,
      beforeWriting: async () => {
        calls.copies += 1
      },
      database: store.database,
      issuerNames: new Map([[EDITOR_ACCOUNT, EDITOR_NAME]]),
      isWriting: true,
      pdf: createDrive().pdf,
      sheets: sheetsOf(sheetCells(lists)),
      ...overrides,
    })
  return { ...store, calls, importSheets }
}

async function invoiceOf(repository: InvoiceRepository, number: string) {
  let invoices = await repository.listInvoices(2027)
  let invoice = invoices.find((candidate) => candidate.number === number)
  assert.ok(invoice !== undefined, `no invoice ${number}`)
  return invoice
}

async function issueIn2027(repository: InvoiceRepository): Promise<string | null> {
  let issueDate = Temporal.PlainDate.from('2027-02-02')
  let dueDate = issueDate.add({ days: 14 })
  let created = await repository.createDraft(draft({ dueDate, issueDate }), EDITOR)
  return (await repository.issueInvoice(created.id, EDITOR)).number
}

describe('an import', () => {
  it('ends with the counts and the totals of the spreadsheet', async () => {
    let { importSheets } = await openImport()
    let report = await importSheets()

    assert.deepEqual(report.problems, [])
    assert.deepEqual(report.sheet, [
      { count: 1, state: 'unpaid', sum: 150_000, year: 2027 },
      { count: 1, state: 'cancelled', sum: 150_000, year: 2027 },
      { count: 1, state: 'paid', sum: 150_000, year: 2027 },
    ])
    assert.deepEqual(report.stored, report.sheet)
    assert.deepEqual([report.addedInvoices, report.addedCustomers, report.known], [3, 1, 0])
  })

  it('keeps an unpaid invoice as it was issued, sent and with its own PDF', async () => {
    let { importSheets, repository } = await openImport()
    await importSheets()
    let invoice = await invoiceOf(repository, '2027004')
    let [saved] = await repository.listCustomers()

    assert.equal(invoice.status, 'sent')
    assert.deepEqual([invoice.sentOn, invoice.sentVia], [null, null])
    assert.equal(invoice.customerId, saved?.id)
    assert.equal(invoice.customer.name, 'ZŠ Příklad 11')
    assert.equal(invoice.deliveryEmail, 'ucetni@skola11.external.test')
    assert.equal(saved?.email, 'hospodarka@skola11.external.test')
    assert.equal(invoice.issuedBy, EDITOR_NAME)
    assert.equal(invoice.issuer.supplier.name, 'Příkladný spolek, z. s.')
    assert.deepEqual(invoice.payments, [])

    let [version] = invoice.versions
    assert.equal(version?.fileId, 'soubor-2027004')
    assert.equal(version?.fileUrl, 'https://drive.external.test/soubor-2027004')
    /* The check a send makes before it attaches the file. */
    assert.ok(matchesFiledDocument(version!.sha256, pdfBytes('soubor-2027004').toString('base64')))
  })

  it('records the payment and the cancellation on their days', async () => {
    let { importSheets, repository } = await openImport()
    await importSheets()
    let paid = await invoiceOf(repository, '2027001')
    let cancelled = await invoiceOf(repository, '2027003')

    assert.deepEqual(
      paid.payments.map(({ amount, confirmed, method, on }) => [
        amount,
        confirmed,
        method,
        on.toString(),
      ]),
      [[150_000, true, 'bank', '2027-01-12']],
    )
    assert.equal(cancelled.status, 'cancelled')
    assert.equal(cancelled.cancelledOn?.toString(), '2027-01-09')
    assert.deepEqual(
      [paid, cancelled].map(({ history }) =>
        history.map(({ kind, occurredOn }) => `${kind} ${occurredOn}`),
      ),
      [
        ['issued 2027-01-05', 'paid 2027-01-12'],
        ['issued 2027-01-05', 'cancelled 2027-01-09'],
      ],
    )
  })

  it('leaves the next number to the invoice issued after it', async () => {
    let { importSheets, repository } = await openImport()
    await importSheets()

    assert.equal(await issueIn2027(repository), '20270005')
    assert.deepEqual(
      (await repository.listInvoices(2027)).map(({ number }) => number),
      ['20270005', '2027004', '2027003', '2027001'],
    )
  })

  it('adds nothing the second time, and changes nothing of what is there', async () => {
    let { calls, importSheets, repository } = await openImport()
    await importSheets()
    let before = await repository.listInvoices(2027)

    let { asked, pdf } = createDrive()
    let report = await importSheets({}, { pdf })

    assert.deepEqual([report.addedInvoices, report.addedCustomers, report.known], [0, 0, 3])
    assert.deepEqual(report.stored, report.sheet)
    assert.deepEqual(await repository.listInvoices(2027), before)
    assert.deepEqual(asked, [])
    assert.equal(calls.copies, 1, 'the database is copied only before something is written')
  })

  it('takes a customer renamed in Fakturace since for the same one', async () => {
    let { importSheets, repository } = await openImport()
    await importSheets()
    let [saved] = await repository.listCustomers()
    await repository.updateCustomer(
      saved!.id,
      customer({ ...saved!, name: 'Nové jméno' }),
      namedAuthor(EDITOR_NAME),
    )
    let lists = sheetCells()
    let report = await importSheets({
      Faktury: [...lists.Faktury, invoiceCells('2027005')],
      Položky: [...lists.Položky, itemCells('2027005')],
    })

    assert.deepEqual([report.addedInvoices, report.addedCustomers], [1, 0])
    assert.equal((await repository.listCustomers()).length, 1)
    assert.equal((await invoiceOf(repository, '2027005')).customerId, saved?.id)
    assert.deepEqual(report.notices.map(describeFinding), [
      'Odběratelé, row 2, Název: Fakturace has this IČO under another name, so the customer there is taken.',
    ])
  })

  it('shows an invoice that has changed since the first import', async () => {
    let { importSheets } = await openImport()
    await importSheets()
    let lists = sheetCells()
    let report = await importSheets({
      Faktury: lists.Faktury.map((cells) =>
        cells['Číslo faktury'] === '2027004'
          ? { ...cells, 'Datum úhrady': '1. 2. 2027', Stav: 'Uhrazeno' }
          : cells,
      ),
    })

    assert.deepEqual(report.sheet, [
      { count: 1, state: 'cancelled', sum: 150_000, year: 2027 },
      { count: 2, state: 'paid', sum: 300_000, year: 2027 },
    ])
    assert.equal(report.stored?.find(({ state }) => state === 'unpaid')?.count, 1)
  })

  it('writes nothing in a dry run, which reports the same', async () => {
    let { calls, importSheets, repository } = await openImport()
    let report = await importSheets({}, { isWriting: false, pdf: null })

    assert.deepEqual(report.stored, report.sheet)
    assert.equal(report.addedInvoices, 3)
    assert.deepEqual(await repository.listInvoices(2027), [])
    assert.deepEqual(await repository.listCustomers(), [])
    assert.equal(calls.copies, 0)
    assert.equal(await issueIn2027(repository), '20270001', 'the series has not moved')
  })
})

describe('an import that does not fit', () => {
  it('writes nothing for one bad row, and names no customer', async () => {
    let { calls, importSheets, repository } = await openImport()
    let report = await importSheets({
      Faktury: [invoiceCells('2027001'), invoiceCells('2027003', { Celkem: 'x' })],
      Odběratelé: [customerCells(), customerCells()],
      Položky: [itemCells('2027001'), itemCells('2027003')],
    })

    assert.deepEqual(report.problems.map(describeFinding), [
      'Faktury, row 3, Celkem: it is not an amount such as 1 234,50.',
      'Odběratelé, row 3, Název: a row above has the same one.',
    ])
    assert.equal(report.stored, null)
    assert.deepEqual(await repository.listInvoices(2027), [])
    assert.deepEqual(await repository.listCustomers(), [])
    assert.equal(calls.copies, 0)
  })

  it('writes nothing while a PDF is missing', async () => {
    let { importSheets, repository } = await openImport()
    let report = await importSheets({}, { pdf: createDrive(['soubor-2027003']).pdf })

    assert.deepEqual(report.problems.map(describeFinding), [
      'Faktury, row 3, ID souboru: the PDF is not on Drive, or it is in the bin.',
    ])
    assert.deepEqual(await repository.listInvoices(2027), [])
  })

  it('writes nothing over a place in the series Fakturace has given out', async () => {
    let { importSheets, repository } = await openImport()
    assert.equal(await issueIn2027(repository), '20270001')
    let report = await importSheets()

    assert.deepEqual(report.problems.map(describeFinding), [
      'Faktury, row 2, Číslo faktury: Fakturace has issued an invoice in this place of the series.',
    ])
    assert.equal((await repository.listInvoices(2027)).length, 1)
  })

  it('writes nothing when somebody issues an invoice meanwhile', async () => {
    let { importSheets, repository } = await openImport()
    let beforeWriting = async () => {
      await issueIn2027(repository)
    }

    await assert.rejects(importSheets({}, { beforeWriting }), /issued during the import/)
    assert.deepEqual(
      (await repository.listInvoices(2027)).map(({ number }) => number),
      ['20270001'],
    )
  })

  it('speaks only of the list that cannot be read', async () => {
    let { importSheets } = await openImport()
    let sheets = sheetsOf(sheetCells())
    let problems = [{ message: 'the file is not CSV.', sheet: 'Položky' as const }]
    let report = await importSheets({}, { sheets: { ...sheets, Položky: { problems, rows: [] } } })

    assert.deepEqual(report.problems, problems)
  })
})

describe('the customer and the issuer of an imported invoice', () => {
  it('are found by the name, a renamed customer by the IČO, and two alike by neither', async () => {
    let { importSheets, repository } = await openImport()
    let numbers = ['2027001', '2027002', '2027003']
    let report = await importSheets({
      Faktury: [
        invoiceCells('2027001'),
        invoiceCells('2027002', { IČO: '10000022', Odběratel: 'Dřívější jméno' }),
        invoiceCells('2027003', { IČO: '10000030', Odběratel: 'Neuložený odběratel' }),
      ],
      Odběratelé: [
        customerCells(),
        customerCells({ IČO: '10000022', Název: 'Nové jméno' }),
        customerCells({ IČO: '10000030', Název: 'První pobočka' }),
        customerCells({ IČO: '10000030', Název: 'Druhá pobočka' }),
      ],
      Položky: numbers.map((number) => itemCells(number)),
    })
    let names = new Map((await repository.listCustomers()).map(({ id, name }) => [id, name]))
    let customerOf = async (number: string) =>
      names.get((await invoiceOf(repository, number)).customerId ?? '')

    assert.deepEqual(await Promise.all(numbers.map(customerOf)), [
      'ZŠ Příklad 11',
      'Nové jméno',
      undefined,
    ])
    assert.deepEqual(report.notices.map(describeFinding), [
      'Faktury, row 4, Odběratel: no customer is certainly the one, so the invoice will be under none.',
    ])
  })

  it('is nobody when an IČO has more customers than one, or is no IČO', async () => {
    let { importSheets, repository } = await openImport()
    let alike = customer({ identificationNumber: '10000022', name: 'Škola' })
    await repository.createCustomer(alike, namedAuthor(EDITOR_NAME))
    let odd = customer({ identificationNumber: '-', name: 'Petr Uložený' })
    await repository.createCustomer(odd, namedAuthor(EDITOR_NAME))
    let numbers = ['2027001', '2027002', '2027003', '2027004']
    let report = await importSheets({
      Faktury: [
        invoiceCells('2027001', { IČO: '10000022', Odběratel: 'Pobočka A' }),
        invoiceCells('2027002', { IČO: '10000022', Odběratel: 'Pobočka B' }),
        invoiceCells('2027003', { IČO: '10000022', Odběratel: 'Zrušená pobočka' }),
        invoiceCells('2027004', { IČO: '-', Odběratel: 'Jan Jednorázový' }),
      ],
      Odběratelé: [
        customerCells({ IČO: '10000022', Název: 'Pobočka A' }),
        customerCells({ IČO: '10000022', Název: 'Pobočka B' }),
      ],
      Položky: numbers.map((number) => itemCells(number)),
    })

    assert.equal(report.addedCustomers, 0)
    assert.deepEqual(
      (await repository.listInvoices(2027)).map(({ customerId }) => customerId),
      [null, null, null, null],
    )
    assert.deepEqual(
      report.notices.map(({ column, row, sheet }) => `${sheet} ${row} ${column}`),
      [
        'Faktury 5 IČO',
        'Odběratelé 2 Název',
        'Odběratelé 3 Název',
        'Faktury 2 Odběratel',
        'Faktury 3 Odběratel',
        'Faktury 4 Odběratel',
        'Faktury 5 Odběratel',
      ],
    )
  })

  it('may be known to Fakturace before', async () => {
    let { importSheets, repository } = await openImport()
    let when = Temporal.Instant.from('2027-01-31T10:00:00Z')
    await repository.recordSignIn(EDITOR_ACCOUNT, 'Eva Vzorová, hospodářka', when)
    let known = await repository.createCustomer(
      customer({ contactName: 'Klára Vzorová', name: 'ZŠ Příklad 11' }),
      namedAuthor(EDITOR_NAME),
    )
    let report = await importSheets({}, { issuerNames: new Map() })
    let invoice = await invoiceOf(repository, '2027001')

    assert.equal(report.addedCustomers, 0)
    assert.equal(invoice.customerId, known.id)
    assert.equal(invoice.issuedBy, 'Eva Vzorová, hospodářka')
    assert.deepEqual(await repository.getCustomer(known.id), known)
  })
})

describe('the background jobs after an import', () => {
  it('neither make nor send an imported invoice again', async () => {
    let { importSheets, repository } = await openImport()
    await importSheets()
    let before = await repository.listInvoices(2027)
    let [saved] = await repository.listCustomers()
    let startsOn = Temporal.PlainDate.from('2027-03-01')
    await repository.createRecurrencePlan(saved!.id, plan({ startsOn }), AUTHOR)

    let rendered: string[] = []
    let pdf: InvoicePdf = {
      ...createDrive().pdf,
      fetchPdf: () => assert.fail('a job read a PDF'),
      async render({ name, number }) {
        rendered.push(number)
        return { fileId: number, fileUrl: '', name, ok: true, sha256: '0'.repeat(64) }
      },
    }
    await runRecurrenceTick(repository, startsOn)
    let unfiled = await fileMissingDocuments(
      repository,
      pdf,
      async () => '',
      () => assert.fail('a document was not filed'),
    )
    let bounce = {
      at: '2027-02-02T08:14:00.000Z',
      failedRecipient: 'ucetni@skola11.external.test',
      messageId: 'm1',
      snippet: '550 5.1.1 ... does not exist',
      subject: 'Faktura 2027004',
    }
    let mailbox = { bounces: async () => ({ bounces: [bounce], ok: true as const }) }
    let swept = await sweepBounces(
      repository,
      mailbox,
      Temporal.Instant.from('2027-02-02T09:00:00Z'),
    )

    assert.deepEqual(rendered, ['20270005'])
    assert.deepEqual(unfiled, [])
    assert.deepEqual(swept, { tagged: [], unmatched: 1 })
    let after = await repository.listInvoices(2027)
    assert.deepEqual(
      after.filter(({ number }) => number !== '20270005'),
      before,
    )
  })
})
