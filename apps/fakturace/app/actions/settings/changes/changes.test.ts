import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { createInvoiceRepository } from '../../../data/invoice-repository.server.ts'
import type { InvoiceRepository } from '../../../data/invoice-repository.ts'
import { createSettingsStore } from '../../../data/settings.server.ts'
import type { Settings } from '../../../domain/invoice.ts'
import { FAKE_ACCOUNTS } from '../../../fake-people.ts'
import { routes } from '../../../routes.ts'
import { startTestApp } from '../../../test-app.server.ts'

/* _Změny Nastavení_ (`9o`) and its section in Settings (`9a`), through the whole app. */

const SETTINGS = routes.settings.index.href()
const CHANGES = routes.settings.changes.href()
const EDITOR = FAKE_ACCOUNTS.editor

type Reader = {
  change(change: (stored: Settings) => Settings): Promise<unknown>
  repository: InvoiceRepository
  /** The page at a path as text, with ordinary spaces. */
  see(path: string): Promise<string>
  send(path: string, fields: Record<string, string>): Promise<Response>
}

async function asAdministrator(run: (reader: Reader) => Promise<void>): Promise<void> {
  let app = await startTestApp()
  try {
    let browser = app.browser()
    await browser.signIn(EDITOR)
    let _csrf = await browser.csrfToken(SETTINGS)
    let settings = createSettingsStore(app.database())
    await run({
      change: (change) => settings.changeSettings(EDITOR.email, change),
      repository: createInvoiceRepository(app.database()),
      async see(path) {
        let html = await textOf(browser.get(path))
        return html
          .replace(/<style.*?<\/style>|<[^>]*>/gs, '')
          .replaceAll(NBSP, ' ')
          .replaceAll('\u2060', '')
      },
      send: (path, fields) => browser.post(path, { _csrf, ...fields }),
    })
  } finally {
    await app.close()
  }
}

describe('the changes of Settings', () => {
  it('show a changed bank account with both numbers, who changed it and when', async () => {
    await asAdministrator(async ({ change, see }) => {
      let account = (accountNumber: string) => (stored: Settings) => ({
        ...stored,
        supplier: { ...stored.supplier, accountNumber },
      })
      await change(account('111/0000'))
      await change(account('222/0000'))

      let page = await see(CHANGES)
      assert.match(page, /Vystavování faktur/)
      assert.match(
        page,
        new RegExp(`\\d{4}, \\d+:\\d\\dZměněn bankovní účet: 111/0000 → 222/0000 · ${EDITOR.name}`),
      )
      assert.match(await see(SETTINGS), /Zobrazit změny/)
    })
  })

  it('close the former wording of a long text under its row', async () => {
    await asAdministrator(async ({ change, see }) => {
      let reminder = (reminderTemplate: string) => (stored: Settings) => ({
        ...stored,
        invoice: { ...stored.invoice, reminderTemplate },
      })
      await change(reminder(''))
      await change(reminder('Zaplaťte prosím.'))
      await change(reminder('Připomínáme platbu.'))

      let page = await see(CHANGES)
      assert.match(page, /Nastaven text upomínky/)
      assert.match(page, /Změněn text upomínky/)
      assert.match(page, /Předchozí zněníZaplaťte prosím\./)
      assert.doesNotMatch(page, /Připomínáme platbu\./)
    })
  })

  /* A browser posts line ends as CRLF, and both e-mail texts go with one save. */
  it('hold nothing after a text was saved as it stands', async () => {
    await asAdministrator(async ({ repository, see, send }) => {
      let before = await repository.getSettings()
      let { invoice } = before
      assert.ok(invoice.emailTemplate.includes('\n'), 'the text no longer has several lines')

      let saved = await send(routes.settings.saveEmail.href(), {
        emailTemplate: invoice.emailTemplate.replaceAll('\n', '\r\n'),
        reminderTemplate: invoice.reminderTemplate.replaceAll('\n', '\r\n'),
      })

      assert.equal(saved.status, 303)
      assert.deepEqual(await repository.getSettings(), before)
      assert.doesNotMatch(await see(CHANGES), /text (?:e.mailu|upomínky)/)
    })
  })

  it('word the payment term in days, the payment code as a choice and the units by name', async () => {
    await asAdministrator(async ({ change, see }) => {
      await change((stored) => ({
        ...stored,
        invoice: { ...stored.invoice, dueDays: 14, qrOnInvoice: true },
        units: ['ks', 'balení'],
      }))
      await change((stored) => ({
        ...stored,
        invoice: { ...stored.invoice, dueDays: 3, qrOnInvoice: false },
        units: ['ks', 'kurz'],
      }))

      let page = await see(CHANGES)
      assert.match(page, /Změněna splatnost: 14 dní → 3 dny/)
      assert.match(page, /Změněna QR platba na faktuře: Ano → Ne/)
      assert.match(page, /Přidáno: kurz; odebráno: balení/)
      assert.match(page, /Předchozí seznamks, balení/)
    })
  })

  it('name who got access, who signs and whose signature is gone', async () => {
    await asAdministrator(async ({ repository, see, send }) => {
      let hana = await repository.recordSignIn(
        'hana@vednemesicnik.test',
        'Hana Vzorová',
        Temporal.Now.instant(),
      )
      await repository.appointSigner(EDITOR.email, hana.id)
      await send(routes.settings.access.add.href(), {
        email: FAKE_ACCOUNTS.colleague.email,
        kind: 'account',
      })

      let page = await see(CHANGES)
      assert.match(page, /Změněno, kdo za spolek podepisuje: nikdo → Hana Vzorová/)
      assert.ok(page.includes(`Přidán správce ${FAKE_ACCOUNTS.colleague.email}`))
    })
  })
})
