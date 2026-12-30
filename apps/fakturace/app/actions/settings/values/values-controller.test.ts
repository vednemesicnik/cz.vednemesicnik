import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { type TestBrowser, textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import type { Settings } from '../../../domain/invoice.ts'
import { INVOICING, ORGANIZATION } from '../../../domain/setting.ts'
import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

/* The values of _Údaje spolku_ and _Vystavování faktur_ (`9a`) through the whole app: a row for
   each, its dialog at an address of its own, and what a save writes. */

const SETTINGS = routes.settings.index.href()
const { invoicing, organization } = routes.settings

let app: Awaited<ReturnType<typeof startTestApp>>
let browser: TestBrowser
let token: string

beforeEach(async () => {
  app = await startTestApp()
  browser = app.browser()
  await browser.signIn(FAKE_ACCOUNTS.editor)
  token = await browser.csrfToken(SETTINGS)
})

afterEach(() => app.close())

function stored(): Promise<Settings> {
  return createInvoiceRepository(app.database()).getSettings()
}

function save(path: string, fields: Record<string, string>): Promise<Response> {
  return browser.post(path, { _csrf: token, ...fields })
}

describe('a value of Settings', () => {
  it('has a row that opens its dialog', async () => {
    let page = await textOf(browser.get(SETTINGS))

    let dialogs = [
      ...Object.entries(ORGANIZATION).map(
        ([value, { title }]) => [organization.ask.href({ value }), title] as const,
      ),
      ...Object.entries(INVOICING).map(
        ([value, { title }]) => [invoicing.ask.href({ value }), title] as const,
      ),
    ]
    for (let [href, title] of dialogs) {
      assert.ok(page.includes(`href="${href}"`), href)
      let dialog = await browser.get(href)
      assert.equal(dialog.status, 200, href)
      assert.ok((await textOf(dialog)).includes(`${title.replaceAll('\u00a0', ' ')}</h2>`), title)
    }
  })

  it('is changed alone, and the page says so', async () => {
    let before = await stored()

    let saved = await save(organization.save.href({ value: 'address' }), {
      city: 'Praha 5',
      street: ' Smyšlená 2 ',
      zip: '000 20',
    })

    assert.equal(saved.status, 303)
    assert.equal(saved.headers.get('Location'), SETTINGS)
    let page = await textOf(browser.get(SETTINGS))
    assert.match(page, /Nastavení uloženo/)
    assert.match(page, /Smyšlená 2, 000 20 Praha 5/)
    assert.deepEqual(await stored(), {
      ...before,
      supplier: { ...before.supplier, city: 'Praha 5', street: 'Smyšlená 2', zip: '000 20' },
    })
  })

  it('keeps a refused dialog open with what was typed and why', async () => {
    let before = await stored()

    let refused = await save(invoicing.save.href({ value: 'bank-account' }), {
      accountNumber: '987654321/0300',
      iban: 'CZ12',
    })

    assert.equal(refused.status, 400)
    let page = await textOf(refused)
    assert.match(page, /Český IBAN začíná písmeny CZ, po kterých následuje 22 číslic\./)
    assert.match(page, /value="CZ12"/)
    assert.match(page, /value="987654321\/0300"/)
    assert.deepEqual(await stored(), before)
  })

  it('turns the QR code off and on in a dialog', async () => {
    let path = invoicing.save.href({ value: 'payment-qr' })

    await save(path, { paymentQr: 'no' })
    assert.equal((await stored()).invoice.qrOnInvoice, false)
    let dialog = await textOf(browser.get(invoicing.ask.href({ value: 'payment-qr' })))
    assert.match(dialog, /<input(?=[^>]*value="no")(?=[^>]*checked)/)

    await save(path, { paymentQr: 'yes' })
    assert.equal((await stored()).invoice.qrOnInvoice, true)
  })

  it('has no other address, not even what an object inherits', async () => {
    for (let value of ['units', 'toString', 'constructor']) {
      assert.equal((await browser.get(organization.ask.href({ value }))).status, 404, value)
      assert.equal((await save(invoicing.save.href({ value }), {})).status, 404, value)
    }
  })

  it('is an administrator’s alone', async () => {
    let member = app.browser()
    await member.signIn(FAKE_ACCOUNTS.colleague)
    let path = organization.save.href({ value: 'name' })
    let before = await stored()
    let memberToken = await member.csrfToken(routes.signature.index.href())

    let refused = await member.post(path, { _csrf: memberToken, name: 'Jiný spolek' })

    assert.equal(refused.headers.get('Location'), routes.invoices.index.href())
    assert.deepEqual(await stored(), before)
  })
})
