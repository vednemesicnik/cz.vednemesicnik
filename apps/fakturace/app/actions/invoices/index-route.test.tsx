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

import { EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import { today } from '../../domain/dates.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { formatAmountWithCurrency } from '../../domain/public/money.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { takeToasts } from '../../middleware/toasts.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import controller from './controller.ts'
import { loadTestEditor, onlyPerson, renderPages } from '../../test-middleware.server.ts'

/**
 * The list of invoices, driven through its real route.
 *
 * What these hold down is that the screen counts two different things by two different dates:
 * the rows are documents, in the year they were issued, and *Zaplaceno* is money, in the period
 * it arrived. `3a`, decided 8 Sep 2026. Each half is right on its own and wrong if it borrows
 * the other's date, so they are checked on one page.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const SIGN_IN_PROBE = '/__seed-session'

async function testRouter(invoices: Invoice[], settings = createSeedState().settings) {
  let repository = await createTestRepository({ ...createSeedState(), invoices, settings })
  let router = createRouter<AppContext>({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadTestEditor(onlyPerson(EDITOR)),
      loadRepository(repository),
      loadDocuments({} as InvoicePdf),
      loadMail({} as MailSend),
      catchProblems(),
      takeToasts(),
    ],
  })

  router.get(SIGN_IN_PROBE, (context) => {
    context.get(Session)?.set(EDITOR_SESSION_KEY, {
      displayName: EDITOR.displayName,
      email: EDITOR.email,
    } satisfies StoredEditor)

    return new Response(null, { status: 204 })
  })

  router.map(routes.invoices, controller)

  return router
}

async function listFor(
  invoices: Invoice[],
  year: number | string,
  settings = createSeedState().settings,
): Promise<string> {
  let router = await testRouter(invoices, settings)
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

/** The words of _Zaplaceno_: what it covers, the amount and the count. */
function paidFigure(html: string): [string, string, string] {
  let figure = /<dt[^>]*>(Zaplaceno v[^<]*)<\/dt>(.*?)<\/div>/s.exec(html)
  assert.ok(figure, 'the page draws no Zaplaceno')
  let [amount = '', count = ''] = [...figure[2]!.matchAll(/<dd[^>]*>(.*?)<\/dd>/gs)].map(
    ([, part]) => part!.replace(/<[^>]*>/g, ''),
  )
  return [figure[1]!, amount, count]
}

describe('the list of invoices and its Zaplaceno', () => {
  it('lists by the day of issue and counts money by the day it arrived', async () => {
    let paidInThisYear = anInvoice('20240007', 450_000, '2024-12-15', '2025-01-10')
    let paidInTheNext = anInvoice('20250031', 120_000, '2025-11-01', '2026-01-05')

    let html = await listFor([paidInThisYear, paidInTheNext], 2025)

    assert.ok(html.includes('20250031'), 'the invoice issued in 2025 is missing from its year')
    assert.ok(!html.includes('20240007'), 'a payment moved an invoice into another year’s list')

    assert.deepEqual(paidFigure(html), [
      'Zaplaceno v roce 2025',
      formatAmountWithCurrency(paidInThisYear.total),
      '1 faktura',
    ])
  })

  it('counts the current year by its current month, and names the month', async () => {
    let reference = today()
    let issuedOn = reference.with({ day: 1 }).toString()
    let paid = anInvoice(`${reference.year}0001`, 450_000, issuedOn, reference.toString())

    let [heading, figure, count] = paidFigure(await listFor([paid], reference.year))

    assert.doesNotMatch(heading, /v roce/, 'the current year is counted as a whole year')
    assert.equal(figure, formatAmountWithCurrency(paid.total))
    assert.equal(count, '1 faktura')
  })
})

describe('the year of the list', () => {
  let { year } = today()
  let lastYear = anInvoice(`${year - 1}0001`, 100_000, `${year - 1}-06-01`, `${year - 1}-06-10`)
  let before = anInvoice(`${year - 3}0001`, 100_000, `${year - 3}-06-01`, `${year - 3}-06-10`)

  it('is the newest one with an invoice when the address names none that has', async () => {
    for (let named of ['', 'abcd', year, year - 2]) {
      let html = await listFor([before, lastYear], named)
      assert.ok(html.includes(`${year - 1}0001`), `year=${named}`)
      assert.ok(!html.includes(`${year - 3}0001`), `year=${named}`)
    }
  })

  it('offers only the years with an invoice, the newest first', async () => {
    let menu = /<details[^>]*data-filter-menu.*?<\/details>/s.exec(
      await listFor([before, lastYear], ''),
    )?.[0]
    assert.deepEqual(menu?.match(/(?<=year=)\d{4}/g), [String(year - 1), String(year - 3)])
  })

  it('is left for the closest other one where the search finds something', async () => {
    let html = await listFor([before, lastYear], `${year - 1}&status=unpaid&q=${year - 3}0001`)
    assert.match(html, new RegExp(`year=${year - 3}&amp;q=${year - 3}0001"[^>]*>Zobrazit výsledky`))
  })
})

describe('the first run', () => {
  it('leads to the supplier’s details only while issuing would be refused', async () => {
    let complete = createSeedState().settings
    let incomplete = { ...complete, supplier: { ...complete.supplier, ico: '' } }

    assert.ok(!(await listFor([], '', complete)).includes('Doplnit údaje spolku'))
    assert.ok((await listFor([], '', incomplete)).includes('Doplnit údaje spolku'))
  })
})
