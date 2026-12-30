import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readSectionHeadings } from '@vednemesicnik/server-kit/fixtures/section-headings.ts'
import { type TestBrowser, textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { afterAll, beforeAll, describe, it } from 'remix/test'

import { FAKE_ACCOUNTS } from '../../fake-people.ts'
import { routes } from '../../routes.ts'
import { startTestApp } from '../../test-app.server.ts'
import { mainOf } from '../../test-html.ts'

/* The page of Settings (`9a`) through the whole app: what stands on it and in what order. Each
   section's own behaviour is in the suite beside it. */

const SETTINGS = routes.settings.index.href()

let app: Awaited<ReturnType<typeof startTestApp>>
let browser: TestBrowser

beforeAll(async () => {
  app = await startTestApp()
  browser = app.browser()
  await browser.signIn(FAKE_ACCOUNTS.editor)
})

afterAll(() => app.close())

async function page(): Promise<string> {
  return mainOf(await textOf(browser.get(SETTINGS)))
}

describe('Nastavení', () => {
  it('stands in the order every app has them in', async () => {
    assert.deepEqual(readSectionHeadings(await page()), [
      'Přístup',
      'Údaje spolku',
      'Podpisy',
      'Vystavování faktur',
      'E‑maily',
      'Měrné jednotky',
      'Tabulka pro účetní',
      'Účty Fakturace',
      'Úlohy na pozadí',
      'Změny Nastavení',
    ])
  })

  it('leads to the pages under it', async () => {
    let html = await page()

    for (let route of [
      routes.settings.email,
      routes.settings.units,
      routes.settings.jobs.index,
      routes.settings.changes,
    ]) {
      assert.ok(html.includes(`href="${route.href()}"`), route.href())
    }
    assert.match(html, /8 měrných jednotek\. Při psaní položek faktury si z nich můžete vybrat\./)
  })

  it('opens the accountant’s sheet, and says when it was last written', async () => {
    let before = await page()
    assert.match(
      before,
      /href="https:\/\/docs\.google\.com\/spreadsheets\/d\/fake-accounting-sheet/,
    )
    assert.match(before, /Aktuální k/)
    assert.match(before, /Zatím neověřeno\./)
  })

  it('says what the mailbox is for, beside the app’s own account', async () => {
    let html = await page()

    assert.match(html, /fakturace\.app@/)
    assert.match(html, /Ve schránce se automaticky vyhledávají zprávy o nedoručení/)
    assert.match(html, /Aplikace se ke schránce nepřihlašuje\./)
  })
})
