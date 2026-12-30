import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createInvoiceRepository } from '../../data/invoice-repository.server.ts'
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { AUTHOR, draft, EDITOR } from '../../data/test-data.server.ts'
import { addTestPerson } from '../../data/test-repository.server.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { toFormData, toFormValues } from '../../domain/invoice-form.ts'
import { renderPaymentQrCodeDataUrl, renderPaymentQrCodeSvg } from '../../domain/qr-code.server.ts'
import { authorOf } from '../../domain/person.ts'
import { FAKE_ACCOUNTS } from '../../fake-people.ts'
import { routes } from '../../routes.ts'
import { startTestApp } from '../../test-app.server.ts'

/*
 * What a change of the bank account in Settings does to the invoices already written, through the
 * whole app: saved by the form, issued by the button, read off what the customer would hold.
 */

type BankAccount = { accountNumber: string; iban: string }

const NEW_ACCOUNT: BankAccount = {
  accountNumber: '987654321/0300',
  iban: 'CZ0003000000000987654321',
}
const LATER_ACCOUNT: BankAccount = {
  accountNumber: '567891234/0300',
  iban: 'CZ0003000000000567891234',
}

type TestApp = Awaited<ReturnType<typeof startTestApp>>
type Browser = ReturnType<TestApp['browser']>

async function inApp(
  run: (app: TestApp, browser: Browser, repository: InvoiceRepository) => Promise<void>,
): Promise<void> {
  let app = await startTestApp()
  try {
    let browser = app.browser()
    await browser.signIn(FAKE_ACCOUNTS.editor)
    await addTestPerson(app.database())
    await run(app, browser, createInvoiceRepository(app.database()))
  } finally {
    await app.close()
  }
}

/** Posts a form with the session's CSRF token, and holds that it was accepted. */
async function submit(browser: Browser, path: string, fields: Record<string, string>) {
  let _csrf = await browser.csrfToken(routes.settings.invoicing.href())
  let response = await browser.post(path, { ...fields, _csrf })
  assert.equal(response.status, 303, path)
}

function changeBankAccount(browser: Browser, account: BankAccount): Promise<void> {
  return submit(browser, routes.settings.saveInvoicing.href(), {
    'invoice.dueDays': '14',
    'supplier.accountNumber': account.accountNumber,
    'supplier.iban': account.iban,
  })
}

/** Holds that the sheet, its QR code and the document filed as the PDF all ask for `account`. */
async function assertAsksFor(
  { app, browser, invoice }: { app: TestApp; browser: Browser; invoice: Invoice },
  account: BankAccount,
) {
  let { id } = invoice
  let expected = {
    ...invoice,
    issuer: { ...invoice.issuer, supplier: { ...invoice.issuer.supplier, ...account } },
  }
  let sheet = await (await browser.get(routes.invoices.preview.href({ id }))).text()
  let qrCode = await (await browser.get(routes.invoices.qrCode.href({ id }))).text()
  let filed = app.services.documents.get(`${invoice.number}.html`)?.bytes.toString('utf8') ?? ''

  assert.ok(sheet.includes(account.accountNumber), 'the sheet prints another account')
  assert.equal(qrCode, await renderPaymentQrCodeSvg(expected))
  assert.ok(filed.includes(account.accountNumber), 'the PDF prints another account')
  assert.ok(
    filed.includes(await renderPaymentQrCodeDataUrl(expected)),
    'the QR code in the PDF pays another account',
  )
}

describe('a bank account changed in Settings', () => {
  it('is on a draft from before the change once it is issued', async () => {
    await inApp(async (app, browser, repository) => {
      let { id } = await repository.createDraft(draft(), EDITOR)

      await changeBankAccount(browser, NEW_ACCOUNT)
      await submit(browser, routes.invoices.issue.href({ id }), {})

      let invoice = await repository.getInvoice(id)
      assert.equal(invoice?.status, 'issued')
      await assertAsksFor({ app, browser, invoice: invoice! }, NEW_ACCOUNT)
    })
  })

  it('leaves an issued invoice as it is, one returned for correction and edited too', async () => {
    await inApp(async (app, browser, repository) => {
      let { id } = await repository.createDraft(draft(), EDITOR)
      await submit(browser, routes.invoices.issue.href({ id }), {})
      let { supplier } = (await repository.getInvoice(id))!.issuer
      await repository.recordSent(
        id,
        {
          isByHand: true,
          on: Temporal.Now.plainDateISO(),
          to: '',
          versionNumber: null,
          via: 'post',
        },
        AUTHOR,
      )

      await changeBankAccount(browser, NEW_ACCOUNT)
      await assertAsksFor({ app, browser, invoice: (await repository.getInvoice(id))! }, supplier)

      let returned = await repository.returnForCorrection(
        id,
        { actKey: null, on: Temporal.Now.plainDateISO(), reason: 'Chybná adresa.' },
        authorOf(EDITOR),
      )
      await changeBankAccount(browser, LATER_ACCOUNT)
      let form = toFormData({ ...toFormValues(returned), note: 'Opravená poznámka.' })
      await submit(
        browser,
        routes.invoices.update.href({ id }),
        Object.fromEntries([...form].map(([name, value]) => [name, String(value)])),
      )

      let corrected = await repository.getInvoice(id)
      assert.equal(corrected?.note, 'Opravená poznámka.')
      await assertAsksFor({ app, browser, invoice: corrected! }, supplier)
    })
  })
})
