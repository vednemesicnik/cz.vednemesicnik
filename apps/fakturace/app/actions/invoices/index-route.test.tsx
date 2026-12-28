import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { AUTHORIZATION_TTL_MS, EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import { createInMemoryInvoiceRepository } from '../../data/in-memory-invoice-repository.server.ts'
import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadAuth } from '../../middleware/auth.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { render } from '../../middleware/render.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { takeToasts } from '../../middleware/toasts.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import controller from './controller.tsx'

/**
 * The list of invoices, driven through its real route.
 *
 * What these hold down is that the screen counts two different things by two different dates:
 * the rows are documents, in the year they were issued, and *Zaplaceno* is money, in the period
 * it arrived. `3a`, decided 8 Sep 2026. Each half is right on its own and wrong if it borrows
 * the other's date, so they are checked on one page.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

function testRouter(invoices: Invoice[], settings = createSeedState().settings) {
  let repository = createInMemoryInvoiceRepository({ ...createSeedState(), invoices, settings })
  let router = createRouter<AppContext>({
    middleware: [
      render(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadAuth(async () => ({ allowed: true, editor: EDITOR })),
      loadRepository(repository),
      loadDocuments({} as InvoicePdf),
      loadMail({} as MailSend),
      catchProblems(),
      takeToasts(),
      loadTheme(),
    ],
  })

  router.get(SIGN_IN_PROBE, (context) => {
    context.get(Session)?.set(EDITOR_SESSION_KEY, {
      authorizedUntil: Date.now() + AUTHORIZATION_TTL_MS,
      displayName: EDITOR.displayName,
      email: EDITOR.email,
      id: 'a1',
    } satisfies StoredEditor)

    return new Response(null, { status: 204 })
  })

  router.map(routes.invoices, controller)

  return router
}

async function listFor(
  invoices: Invoice[],
  year: number,
  settings = createSeedState().settings,
): Promise<string> {
  let router = testRouter(invoices, settings)
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  let response = await router.fetch(
    new Request(`http://localhost${routes.invoices.index.href()}?year=${year}`, {
      headers: { cookie: setCookie.slice(0, setCookie.indexOf(';')) },
    }),
  )
  assert.equal(response.status, 200)

  return await response.text()
}

/**
 * An issued invoice out of the fixtures, issued and paid in full on the days given. The amount is
 * its own so that a figure on the page can only have come from one of them.
 */
function anInvoice(number: string, total: number, issuedOn: string, paidOn: string): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  let issueDate = Temporal.PlainDate.from(issuedOn)

  return {
    ...issued,
    dueDate: issueDate.add({ days: 14 }),
    id: `invoice-${number}`,
    issueDate,
    number,
    payments: [
      {
        actKey: null,
        amount: total,
        confirmed: true,
        id: `payment-${number}`,
        method: 'bank',
        on: Temporal.PlainDate.from(paidOn),
      },
    ],
    total,
    writeOff: null,
  }
}

/** The *Zaplaceno* tile's heading, figure and count, in that order. */
function paidTile(html: string): [string, string, string] {
  let tile =
    /(Zaplaceno v [^<]+)<\/div>\s*<div[^>]*>([^<]*)<\/div>\s*<div[^>]*>([^<]*)<\/div>/.exec(html)
  assert.ok(tile, 'the page draws no Zaplaceno tile')

  return [tile[1]!, tile[2]!, tile[3]!]
}

describe('the list of invoices and its Zaplaceno tile', () => {
  it('lists by the day of issue and counts money by the day it arrived', async () => {
    let paidInThisYear = anInvoice('20240007', 450_000, '2024-12-15', '2025-01-10')
    let paidInTheNext = anInvoice('20250031', 120_000, '2025-11-01', '2026-01-05')

    let html = await listFor([paidInThisYear, paidInTheNext], 2025)

    assert.ok(html.includes('20250031'), 'the invoice issued in 2025 is missing from its year')
    assert.ok(!html.includes('20240007'), 'a payment moved an invoice into another year’s list')

    assert.deepEqual(paidTile(html), [
      'Zaplaceno v roce 2025',
      formatAmountWithCurrency(paidInThisYear.total),
      '1 faktura',
    ])
  })

  it('counts the current year by its current month, and names the month', async () => {
    let reference = today()
    let issuedOn = reference.with({ day: 1 }).toString()
    let paid = anInvoice(`${reference.year}0001`, 450_000, issuedOn, reference.toString())

    let [heading, figure, count] = paidTile(await listFor([paid], reference.year))

    assert.doesNotMatch(heading, /v roce/, 'the current year is counted as a whole year')
    assert.equal(figure, formatAmountWithCurrency(paid.total))
    assert.equal(count, '1 faktura')
  })
})

/*
 * The empty year through the real routes: the controller is what knows whether any year has an
 * invoice and whether Nastavení is complete, and the page only draws what it is told.
 */
describe('a year with no invoice, through the routes', () => {
  let year = today().year

  it('treats an empty store as a first run and a year beside others as a quiet one', async () => {
    let first = await listFor([], year)
    assert.ok(first.includes('>Zatím tu není žádná faktura<'))

    let lastYear = anInvoice(`${year - 1}0001`, 100000, `${year - 1}-06-01`, `${year - 1}-06-10`)
    let quiet = await listFor([lastYear], year)
    assert.ok(quiet.includes(`>Za rok ${year} tu není žádná faktura<`))
    assert.ok(quiet.includes(`Přejít na ${year - 1}`))
  })

  it('offers Doplnit údaje dodavatele only while issuing would be refused', async () => {
    let complete = createSeedState().settings
    let incomplete = { ...complete, supplier: { ...complete.supplier, ico: '' } }

    assert.ok(!(await listFor([], year, complete)).includes('Doplnit údaje dodavatele'))
    assert.ok((await listFor([], year, incomplete)).includes('Doplnit údaje dodavatele'))
  })
})
