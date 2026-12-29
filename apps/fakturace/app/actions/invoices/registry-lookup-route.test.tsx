import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { logger } from 'remix/middleware/logger'
import { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { AUTHORIZATION_TTL_MS, EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import { today } from '../../domain/dates.ts'
import type { InvoiceFormValues } from '../../domain/invoice-form.ts'
import { createEmptyFormValues, toFormData, toFormValues } from '../../domain/invoice-form.ts'
import type { RegistryLookup } from '../../domain/public/registry.ts'
import { normalizeIco } from '../../domain/public/registry.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadAuth } from '../../middleware/auth.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { loadRegistry } from '../../middleware/registry.server.ts'
import { render } from '../../middleware/render.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { takeToasts } from '../../middleware/toasts.server.ts'
import type { Registry } from '../../registry/registry.server.ts'
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import controller from './controller.tsx'

/**
 * *Načíst z ARES* as the round trip it is without JavaScript (`9c/5`): what the form redraws for
 * each answer, and that nothing but that press ever reaches the register.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

const FOUND: RegistryLookup = {
  party: {
    city: 'Příkladov',
    name: 'Město Příklad',
    street: 'Příkladná 1',
    taxNumber: 'CZ10101013',
    zip: '999 01',
  },
  status: 'found',
}

/** Answers from a fixed map, and counts every question it is asked. */
function countingRegistry(answers: Record<string, RegistryLookup>) {
  let asked: string[] = []
  let registry: Registry = {
    async lookup(ico) {
      asked.push(ico)
      return answers[normalizeIco(ico)] ?? { status: 'not-found' }
    },
  }

  return { asked, registry }
}

async function setUp(answers: Record<string, RegistryLookup> = { '10101013': FOUND }) {
  let state = createSeedState()
  let repository = await createTestRepository(state)
  let { asked, registry } = countingRegistry(answers)

  let router = createRouter<AppContext>({
    middleware: [
      logger(),
      render(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadAuth(async () => ({ allowed: true, editor: EDITOR })),
      loadRepository(repository),
      loadDocuments({} as InvoicePdf),
      loadMail({} as MailSend),
      loadRegistry(registry),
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

  return { asked, repository, router, state }
}

type Setup = Awaited<ReturnType<typeof setUp>>

async function signIn({ router }: Setup): Promise<string> {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

async function get(setup: Setup, path: string, cookie: string): Promise<string> {
  let response = await setup.router.fetch(
    new Request(`http://localhost${path}`, { headers: { cookie } }),
  )
  assert.equal(response.status, 200)
  return await response.text()
}

/** A press of one of the form's buttons, with the token read off the rendered form. */
async function press(
  setup: Setup,
  intent: string,
  values: InvoiceFormValues,
  path = routes.invoices.create.href(),
) {
  let cookie = await signIn(setup)
  let page = await get(setup, routes.invoices.new.href(), cookie)
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(page)
  assert.ok(token, 'the invoice form rendered no CSRF token')

  let body = toFormData(values)
  body.set('_csrf', token[1]!)
  body.set('intent', intent)

  let response = await setup.router.fetch(
    new Request(`http://localhost${path}`, { body, headers: { cookie }, method: 'POST' }),
  )

  return { html: await response.text(), response }
}

function blankForm(setup: Setup, customer: Partial<InvoiceFormValues['customer']>) {
  let values = createEmptyFormValues(today(), setup.state.settings)
  return { ...values, customer: { ...values.customer, ...customer } }
}

function inputValue(html: string, name: string): string | undefined {
  let tag = new RegExp(`<input[^>]*name="${name.replace('.', '\\.')}"[^>]*>`).exec(html)?.[0]
  return tag === undefined ? undefined : /value="([^"]*)"/.exec(tag)?.[1]
}

describe('Načíst z ARES without JavaScript', () => {
  it('fills the billing block over what was typed, and says the DIČ came too', async () => {
    let setup = await setUp()
    let invoicesBefore = (await setup.repository.listInvoices(today().year)).length

    let { html, response } = await press(
      setup,
      'lookup-registry',
      blankForm(setup, {
        identificationNumber: '1010 1013',
        name: 'Napsané jméno',
        street: 'Napsaná 5',
      }),
    )

    assert.equal(response.status, 200)
    assert.deepEqual(setup.asked, ['1010 1013'])
    assert.equal(inputValue(html, 'customer.name'), 'Město Příklad')
    assert.equal(inputValue(html, 'customer.street'), 'Příkladná 1')
    assert.equal(inputValue(html, 'customer.taxNumber'), 'CZ10101013')
    assert.equal(inputValue(html, 'customer.identificationNumber'), '10101013')
    assert.ok(html.includes('Název, adresa a DIČ načteny z ARES.'))
    assert.match(
      html,
      /<input[^>]*data-registry-answer="found"[^>]*name="customer\.identificationNumber"/,
    )
    assert.equal(
      (await setup.repository.listInvoices(today().year)).length,
      invoicesBefore,
      'a lookup wrote a koncept',
    )
  })

  it('says a DIČ went only where one stood in the field before', async () => {
    let withoutTaxNumber = { ...FOUND, party: { ...FOUND.party, taxNumber: '' } } as RegistryLookup

    let setup = await setUp({ '10101013': withoutTaxNumber })
    let removed = await press(
      setup,
      'lookup-registry',
      blankForm(setup, { identificationNumber: '10101013', taxNumber: 'CZ99999999' }),
    )
    let neverThere = await press(
      setup,
      'lookup-registry',
      blankForm(setup, { identificationNumber: '10101013' }),
    )

    assert.equal(inputValue(removed.html, 'customer.taxNumber'), '')
    assert.ok(
      removed.html.includes(
        'Název a adresa načteny z ARES. Dosavadní DIČ bylo odstraněno — ARES ho neposkytl.',
      ),
    )
    assert.ok(
      neverThere.html.includes(
        'Název a adresa načteny z ARES. DIČ nevyplněno — ARES ho neposkytl.',
      ),
    )
  })

  it('refuses an IČO that cannot be one at its field, and never asks the register', async () => {
    let setup = await setUp()

    let malformed = await press(
      setup,
      'lookup-registry',
      blankForm(setup, { identificationNumber: '1234' }),
    )
    let empty = await press(
      setup,
      'lookup-registry',
      blankForm(setup, { identificationNumber: '' }),
    )

    assert.deepEqual(setup.asked, [])
    assert.ok(malformed.html.includes('IČO musí mít osm číslic.'))
    assert.ok(empty.html.includes('IČO musí mít osm číslic.'))
    assert.ok(!malformed.html.includes('Fakturu nelze'), 'a refused lookup drew the save summary')
  })

  it('says an IČO the register does not know in grey, and writes nothing', async () => {
    let setup = await setUp()

    let { html } = await press(
      setup,
      'lookup-registry',
      blankForm(setup, { identificationNumber: '20202020', name: 'Napsané jméno' }),
    )

    assert.equal(inputValue(html, 'customer.name'), 'Napsané jméno')
    assert.ok(html.includes('Zkontrolujte IČO — ARES ho nezná.'))
    assert.match(html, /<p[^>]*data-registry-answer="not-found"/)
  })

  it('offers Zkusit znovu when the register did not answer, and the invoice still saves', async () => {
    let setup = await setUp({ '10101013': { status: 'unreachable' } })
    let values = blankForm(setup, { identificationNumber: '10101013', name: 'Napsané jméno' })

    let lookup = await press(setup, 'lookup-registry', values)
    assert.ok(lookup.html.includes('Údaje z ARES se nepodařilo načíst.'))
    assert.match(lookup.html, /<button[^>]*value="lookup-registry"[^>]*>Zkusit znovu<\/button>/)

    let saved = await press(setup, 'save', values)
    assert.equal(saved.response.status, 303, 'an outage of the register stopped the save')
  })

  it('leaves the link to a stored customer where it was', async () => {
    let setup = await setUp()
    let customer = setup.state.customers[0]
    assert.ok(customer)

    let { html } = await press(setup, 'lookup-registry', {
      ...blankForm(setup, { identificationNumber: '10101013' }),
      customerId: customer.id,
    })

    assert.match(html, new RegExp(`<option[^>]*selected[^>]*value="${customer.id}"`))
  })

  it('works the same on a koncept being edited', async () => {
    let setup = await setUp()
    let draft = setup.state.invoices.find((invoice) => invoice.status === 'draft')
    assert.ok(draft)

    let { html } = await press(
      setup,
      'lookup-registry',
      {
        ...toFormValues(draft),
        customer: { ...toFormValues(draft).customer, identificationNumber: '10101013' },
      },
      routes.invoices.update.href({ id: draft.id }),
    )

    assert.equal(inputValue(html, 'customer.name'), 'Město Příklad')
  })
})

describe('what never asks the register', () => {
  it('is opening a form, picking a customer, or saving', async () => {
    let setup = await setUp()
    let cookie = await signIn(setup)
    let customer = setup.state.customers[0]
    assert.ok(customer)

    await get(setup, routes.invoices.new.href(), cookie)
    await press(setup, 'pick-customer', {
      ...blankForm(setup, { identificationNumber: '10101013' }),
      customerId: customer.id,
    })
    await press(
      setup,
      'save',
      blankForm(setup, { identificationNumber: '10101013', name: 'Napsané jméno' }),
    )

    assert.deepEqual(setup.asked, [])
  })

  it('draws the idle hint and the button on a fresh form', async () => {
    let setup = await setUp()
    let html = await get(setup, routes.invoices.new.href(), await signIn(setup))

    assert.match(html, /<button[^>]*formnovalidate[^>]*value="lookup-registry"[^>]*>Načíst z ARES/)
    assert.ok(html.includes('Načtení z ARES přepíše název, adresu a DIČ — i dosud vyplněné údaje.'))
    assert.ok(html.includes('data-waiting-line="billing-party"'))
  })
})
