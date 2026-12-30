import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import { createGoogleAsk } from '@vednemesicnik/server-kit/google/google-ask.server.ts'
import { describe, it, type TestContext } from 'remix/test'

import type { InvoiceRepository } from '../data/invoice-repository.ts'
import { createTestRepository } from '../data/test-repository.server.ts'
import { ACCOUNTING_EXPORT_HEADER, accountingExportRows } from '../domain/accounting-export.ts'
import type { Invoice } from '../domain/invoice.ts'
import { createAccountingSheet } from '../google/accounting-sheet.server.ts'
import {
  createFakeAccountingSheet,
  fakeCellText,
  type FakeTab,
} from '../google/fake-accounting-sheet.server.ts'
import { fingerprintRows, runAccounting } from './accounting.server.ts'

const AT = Temporal.Instant.from('2026-08-03T10:00:00Z')
const TODAY = Temporal.PlainDate.from('2026-08-03')

function sheetOn({ isConnected = true }: { isConnected?: boolean } = {}) {
  let fake = createFakeAccountingSheet()
  let account = {
    fetch: fake.fetch,
    token: async () =>
      isConnected
        ? { accessToken: 'fake', expiresAt: AT, ok: true }
        : { ok: false, reason: 'not-connected' },
  } satisfies AccountToken
  let call = createGoogleAsk({ account, area: 'accounting', reportError: () => {} })
  return { fake, sheet: createAccountingSheet({ call, spreadsheetId: 'a-sheet' }) }
}

/** The books with the invoices of 2026 and one more year, which has a single document. */
async function twoYears(): Promise<InvoiceRepository> {
  let repository = await createTestRepository()
  let invoices = await repository.listInvoices(2026)
  let [issued] = invoices.filter(({ number, status }) => number !== null && status !== 'draft')
  let older: Invoice = {
    ...issued!,
    customer: { ...issued!.customer, identificationNumber: '00012345', name: '=1+1' },
    number: '20250001',
  }
  return {
    ...repository,
    listInvoices: async (year) => (year === 2025 ? [older] : year === 2026 ? invoices : []),
    listYears: async () => [2027, 2026, 2025],
  }
}

function quiet(testContext: TestContext) {
  testContext.mock.method(console, 'error', () => {})
  testContext.mock.method(console, 'log', () => {})
}

/** A tab as a person made it, or the script left it. */
function tabOf(tab: Partial<FakeTab>): FakeTab {
  return { columnCount: 3, frozenRowCount: 0, id: 0, marks: [], rowCount: 2, rows: [], ...tab }
}

describe('keeping the accountant’s sheet in step', () => {
  it('gives every year with a document its tab, under the header', async (testContext) => {
    quiet(testContext)
    let { fake, sheet } = sheetOn()
    let repository = await twoYears()

    assert.equal(await runAccounting({ repository, sheet }, AT), undefined)

    assert.deepEqual([...fake.tabs.keys()], ['2025', '2026'])
    let [header, ...rows] = fake.tabs.get('2026')!.rows
    assert.deepEqual(header!.map(fakeCellText), ACCOUNTING_EXPORT_HEADER)
    assert.deepEqual(rows, accountingExportRows(await repository.listInvoices(2026), TODAY))
    assert.equal(fake.tabs.get('2026')!.frozenRowCount, 1)
    assert.equal(fake.writes, 1)
  })

  it('writes a customer’s name and number as they are kept, never as a formula', async (testContext) => {
    quiet(testContext)
    let { fake, sheet } = sheetOn()
    await runAccounting({ repository: await twoYears(), sheet }, AT)

    let row = fake.tabs.get('2025')!.rows[1]!
    let cellOf = (name: (typeof ACCOUNTING_EXPORT_HEADER)[number]) =>
      row[ACCOUNTING_EXPORT_HEADER.indexOf(name)]?.userEnteredValue
    assert.deepEqual(cellOf('Odběratel'), { stringValue: '=1+1' })
    assert.deepEqual(cellOf('IČO'), { stringValue: '00012345' })
  })

  it('writes nothing while the sheet says exactly this, and one year when one changed', async (testContext) => {
    quiet(testContext)
    let { fake, sheet } = sheetOn()
    let repository = await twoYears()
    await runAccounting({ repository, sheet }, AT)
    await runAccounting({ repository, sheet }, AT)
    assert.equal(fake.writes, 1)

    let before = structuredClone(fake.tabs.get('2026'))
    let [older] = await repository.listInvoices(2025)
    let changed: InvoiceRepository = {
      ...repository,
      listInvoices: async (year) =>
        year === 2025 ? [{ ...older!, orderNumber: 'OBJ-1' }] : repository.listInvoices(year),
    }
    await runAccounting({ repository: changed, sheet }, AT)

    assert.equal(fake.writes, 2)
    assert.deepEqual(fake.tabs.get('2026'), before)
    assert.ok(fake.tabs.get('2025')!.rows[1]!.map(fakeCellText).includes('OBJ-1'))
  })

  it('takes over a tab the script left, whatever its size, and its marks with it', async (testContext) => {
    quiet(testContext)
    let { fake, sheet } = sheetOn()
    let stale = [{ userEnteredValue: { stringValue: 'stale' } }]
    fake.tabs.set(
      '2025',
      tabOf({
        id: 7,
        marks: [
          { id: 901, key: 'billing.fingerprint', value: 'old' },
          { id: 902, key: 'somebody-elses', value: 'kept' },
        ],
        rowCount: 40,
        rows: Array.from({ length: 30 }, () => stale),
      }),
    )
    fake.tabs.set('Poznámky', tabOf({ id: 2026 }))

    assert.equal(await runAccounting({ repository: await twoYears(), sheet }, AT), undefined)

    let tab = fake.tabs.get('2025')!
    assert.equal(tab.id, 7)
    assert.equal(tab.rows.length, 2)
    assert.equal(tab.rowCount, 40)
    assert.deepEqual(tab.marks.map(({ key }) => key).toSorted(), [
      'fakturace-export',
      'somebody-elses',
    ])
    assert.equal(fake.tabs.get('2026')!.id, 2027)
    assert.deepEqual(fake.tabs.get('Poznámky')!.rows, [])
  })

  it('empties the tab of the current year when its last document is gone', async (testContext) => {
    quiet(testContext)
    let { fake, sheet } = sheetOn()
    let repository = await twoYears()
    await runAccounting({ repository, sheet }, AT)

    let without: InvoiceRepository = {
      ...repository,
      listInvoices: async (year) => (year === 2026 ? [] : repository.listInvoices(year)),
    }
    await runAccounting({ repository: without, sheet }, AT)

    assert.equal(fake.tabs.get('2026')!.rows.length, 1)
  })

  it('leaves the sheet as it was when the write is refused, and writes it with the next run', async (testContext) => {
    quiet(testContext)
    let { fake, sheet } = sheetOn()
    fake.tabs.set('2025', tabOf({ rows: [[{ userEnteredValue: { stringValue: 'as it was' } }]] }))
    let before = structuredClone(fake.tabs)
    let repository = await twoYears()

    fake.setMode('write-refused')
    let report = await runAccounting({ repository, sheet }, AT)
    assert.match(report?.error ?? '', /refused/)
    assert.deepEqual(fake.tabs, before)

    fake.setMode('answers')
    assert.equal(await runAccounting({ repository, sheet }, AT), undefined)
    assert.equal(fake.tabs.size, 2)
  })

  it('finds a write whose answer was lost, and does not repeat it', async (testContext) => {
    quiet(testContext)
    let { fake, sheet } = sheetOn()
    let repository = await twoYears()

    fake.setMode('lost')
    let report = await runAccounting({ repository, sheet }, AT)
    assert.match(report?.error ?? '', /did not answer/)

    fake.setMode('answers')
    assert.equal(await runAccounting({ repository, sheet }, AT), undefined)
    assert.equal(fake.writes, 1)
  })

  it('fails by the name of what is missing', async (testContext) => {
    quiet(testContext)
    let repository = await twoYears()

    let unnamed = await runAccounting({ repository, sheet: null }, AT)
    assert.match(unnamed?.error ?? '', /ACCOUNTING_SPREADSHEET_ID/)

    let { fake, sheet } = sheetOn({ isConnected: false })
    let unconnected = await runAccounting({ repository, sheet }, AT)
    assert.match(unconnected?.error ?? '', /account is not connected/)
    assert.equal(fake.writes, 0)
  })

  it('counts what is past due by Prague’s day', async (testContext) => {
    quiet(testContext)
    let { fake, sheet } = sheetOn()
    let repository = await twoYears()
    let lateEvening = Temporal.Instant.from('2026-08-02T22:30:00Z')

    await runAccounting({ repository, sheet }, lateEvening)

    let expected = accountingExportRows(await repository.listInvoices(2026), TODAY)
    assert.deepEqual(fake.tabs.get('2026')!.rows.slice(1), expected)
  })
})

describe('the fingerprint', () => {
  it('moves with what a cell says and with how it is written, and with nothing else', () => {
    let text = { userEnteredValue: { stringValue: '1' } }
    let number = { userEnteredValue: { numberValue: 1 } }

    assert.equal(fingerprintRows([[text]]), fingerprintRows([[text]]))
    assert.notEqual(fingerprintRows([[text]]), fingerprintRows([[number]]))
    assert.notEqual(fingerprintRows([[text], [text]]), fingerprintRows([[text, text]]))
  })
})
