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
import { today } from '../../domain/dates.ts'
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import type { CustomerDelivery } from '../../domain/customer.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { toFormData, toFormValues } from '../../domain/invoice-form.ts'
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
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import controller from './controller.tsx'

/**
 * `5d`'s act, driven through the real routes.
 *
 * The accounting half is the same for all four — number, PDF, payment term — so what is worth
 * holding down here is everything around it: **where each one lands**, that the remember row
 * writes only what somebody said, and that the form can save and issue in one POST without
 * leaving a koncept behind when it refuses.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

/** Answers as the converter would; issuing files a document before it can redirect anywhere. */
const PDF: InvoicePdf = {
  async fetchPdf() {
    throw new Error('the issuing act never fetches a filed document')
  },
  async render(document) {
    return {
      fileId: `drive-${document.version ?? 1}`,
      fileUrl: `https://drive.example/${document.version ?? 1}`,
      ok: true,
      sha256: 'b'.repeat(64),
    }
  },
}

async function testRouter(state = createSeedState(), given?: InvoiceRepository) {
  let repository = given ?? (await createTestRepository(state))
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
      loadDocuments(PDF),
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

async function browserWithSession(router: Awaited<ReturnType<typeof testRouter>>) {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

/** The token off a rendered form, which is the only proof the page ships one the action takes. */
async function tokenFor(router: Awaited<ReturnType<typeof testRouter>>, cookie: string) {
  let form = await router.fetch(
    new Request(`http://localhost${routes.invoices.new.href()}`, { headers: { cookie } }),
  )
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await form.text())
  assert.ok(token, 'the invoice form rendered no CSRF token')

  return token[1]!
}

/** The doklad's own split button: one POST to `/issue` carrying the pressed half's value. */
async function issue(
  router: Awaited<ReturnType<typeof testRouter>>,
  invoice: Invoice,
  fields: Record<string, string> = {},
) {
  let cookie = await browserWithSession(router)
  let body = new FormData()
  body.set('_csrf', await tokenFor(router, cookie))
  for (let [name, value] of Object.entries(fields)) body.set(name, value)

  return await router.fetch(
    new Request(`http://localhost${routes.invoices.issue.href({ id: invoice.id })}`, {
      body,
      headers: { cookie },
      method: 'POST',
    }),
  )
}

/** The form's split button: the same act, submitting the whole form with an `issue-` intent. */
async function submitIssue(
  router: Awaited<ReturnType<typeof testRouter>>,
  {
    action,
    invoice,
    landing,
    remember = false,
  }: {
    action: string
    invoice: Invoice
    /** Left out where the point is a submission whose radios never reached the browser. */
    landing?: string
    remember?: boolean
  },
) {
  let cookie = await browserWithSession(router)
  let body = toFormData(toFormValues(invoice))
  body.set('_csrf', await tokenFor(router, cookie))
  body.set('intent', 'issue')
  if (landing !== undefined) body.set('landing', landing)
  if (remember) body.set('remember', 'email')

  return await router.fetch(
    new Request(`http://localhost${action}`, { body, headers: { cookie }, method: 'POST' }),
  )
}

/** The fixtures' draft, and the store it came from. */
async function aDraft(overrides: Partial<Invoice> = {}) {
  let state = createSeedState()
  let draft = state.invoices.find((invoice) => invoice.number === null)
  assert.ok(draft, 'the fixtures no longer contain a draft')

  let invoice = { ...draft, ...overrides }
  let repository = await createTestRepository({
    ...state,
    invoices: state.invoices.map((each) => (each.id === draft.id ? invoice : each)),
  })

  return { invoice, repository, router: await testRouter(state, repository) }
}

describe('where each of the four acts lands', () => {
  /*
   * `5d`'s table *Kam tlačítko vede*. The e-mail half stops at `8b` rather than sending, because
   * that screen is where the message *„se přepisuje pro tuhle jednu fakturu"* — and the print
   * half can only open a dialog, since *„Tisk aplikace nevidí"*. One of them performing and the
   * other merely offering is the thing the design refuses.
   */
  let landings: [string, (id: string) => string][] = [
    ['send', (id) => routes.invoices.compose.href({ id })],
    ['print', (id) => `${routes.invoices.preview.href({ id })}?print=1`],
    ['pdf', (id) => `${routes.invoices.detail.href({ id })}?download=1`],
    ['plain', (id) => routes.invoices.detail.href({ id })],
  ]

  for (let [landing, target] of landings) {
    it(`${landing} → ${target('…')}`, async () => {
      let { invoice, repository, router } = await aDraft()

      let response = await issue(router, invoice, { landing })

      assert.equal(response.status, 303)
      assert.equal(response.headers.get('Location'), target(invoice.id))
      assert.notEqual(
        (await repository.getInvoice(invoice.id))?.number,
        null,
        'the act landed without spending a number',
      )
    })
  }

  /* Every `Vystavit` posted before the field existed carries none of it, and must keep meaning
     the act that only issues. */
  it('lands on the doklad when no half was named at all', async () => {
    let { invoice, router } = await aDraft()

    let response = await issue(router, invoice)

    assert.equal(response.headers.get('Location'), routes.invoices.detail.href({ id: invoice.id }))
  })

  /* `routes.invoices.send` is the POST that records what left; a 303 onto it would be a 405. */
  it('sends the reader to the screen that writes the message, not to the one that records it', async () => {
    let { invoice, router } = await aDraft()

    let response = await issue(router, invoice, { landing: 'send' })
    let landed = await router.fetch(
      new Request(`http://localhost${response.headers.get('Location')}`, {
        headers: { cookie: await browserWithSession(router) },
      }),
    )

    assert.equal(landed.status, 200)
  })
})

describe('Zapamatovat u odběratele, and the one value it writes', () => {
  async function cardAfterIssuing(delivery: CustomerDelivery, fields: Record<string, string>) {
    let state = createSeedState()
    let draft = state.invoices.find((invoice) => invoice.number === null)
    assert.ok(draft?.customerId, 'the fixtures no longer contain a draft with a stored customer')

    let repository = await createTestRepository({
      ...state,
      customers: state.customers.map((customer) =>
        customer.id === draft.customerId ? { ...customer, delivery } : customer,
      ),
    })

    await issue(await testRouter(state, repository), draft, fields)

    return (await repository.getCustomer(draft.customerId))?.delivery
  }

  it('writes E-mailem to the card when the box was ticked', async () => {
    assert.equal(
      await cardAfterIssuing('in-person', { landing: 'send', remember: 'email' }),
      'email',
    )
  })

  it('leaves the card alone when nobody ticked it', async () => {
    assert.equal(await cardAfterIssuing('in-person', { landing: 'send' }), 'in-person')
  })

  /*
   * The card knows *Osobně* and *Poštou*, the invoice only *vytisknout* — so a tick above a print
   * act has no value to write, and writing one would put a sentence nobody said into the address
   * book. The row is not drawn there; a body that carries the field anyway is ignored.
   */
  it('never writes anything above a print act, however the form was posted', async () => {
    let state = createSeedState()
    let draft = state.invoices.find((invoice) => invoice.number === null)
    assert.ok(draft?.customerId)

    /* The card says *Osobně* and this invoice prints, so the row was never drawn — and the one
       value the field could carry, `email`, is the one thing that must not land on that card. */
    let repository = await createTestRepository({
      ...state,
      customers: state.customers.map((customer) =>
        customer.id === draft.customerId
          ? { ...customer, delivery: 'in-person' as const }
          : customer,
      ),
      invoices: state.invoices.map((invoice) =>
        invoice.id === draft.id ? { ...invoice, delivery: 'print' as const } : invoice,
      ),
    })

    await issue(await testRouter(state, repository), draft, { landing: 'print', remember: 'email' })

    assert.equal((await repository.getCustomer(draft.customerId))?.delivery, 'in-person')
  })
})

describe('saving and issuing in one POST', () => {
  /*
   * A koncept is a koncept whether or not it has been saved, so the act stands on the form's
   * head too.
   */
  it('issues a koncept from its own edit form', async () => {
    let { invoice, repository, router } = await aDraft()

    let response = await submitIssue(router, {
      action: routes.invoices.update.href({ id: invoice.id }),
      invoice,
      landing: 'send',
    })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.invoices.compose.href({ id: invoice.id }))
    assert.notEqual((await repository.getInvoice(invoice.id))?.number, null)
  })

  /*
   * The panel chooses and the button acts, so what runs is the row that was picked — never the
   * delivery the head happened to be drawn from. `5d`: *„Jednorázová výjimka."*
   */
  it('runs the variant that was picked, not the one the delivery would have chosen', async () => {
    let { invoice, router } = await aDraft({ delivery: 'email' })

    let response = await submitIssue(router, {
      action: routes.invoices.update.href({ id: invoice.id }),
      invoice,
      landing: 'print',
    })

    assert.equal(
      response.headers.get('Location'),
      `${routes.invoices.preview.href({ id: invoice.id })}?print=1`,
    )
  })

  /* A form whose radios never reached the browser names the act and no variant. */
  it('does the least when the act arrives without a variant', async () => {
    let { invoice, router } = await aDraft({ delivery: 'email' })

    let response = await submitIssue(router, {
      action: routes.invoices.update.href({ id: invoice.id }),
      invoice,
    })

    assert.equal(response.headers.get('Location'), routes.invoices.detail.href({ id: invoice.id }))
  })

  it('writes nothing at all when the form cannot be issued', async () => {
    let state = createSeedState()
    let draft = state.invoices.find((invoice) => invoice.number === null)
    assert.ok(draft)

    let repository = await createTestRepository(state)
    let router = await testRouter(state, repository)
    let before = (await repository.listInvoices(draft.issueDate.year)).length

    let body = toFormData(toFormValues(draft))
    let cookie = await browserWithSession(router)
    body.set('_csrf', await tokenFor(router, cookie))
    body.set('intent', 'issue')
    body.set('landing', 'send')
    body.set('customer.name', '')

    let response = await router.fetch(
      new Request(`http://localhost${routes.invoices.create.href()}`, {
        body,
        headers: { cookie },
        method: 'POST',
      }),
    )
    let html = await response.text()

    assert.equal(response.status, 400)
    assert.equal(
      (await repository.listInvoices(draft.issueDate.year)).length,
      before,
      'a refused issuing left a koncept behind',
    )

    /* `9c`: *„Souhrn jmenuje akt, který selhal"* — and from 20 Aug 2026 there are two acts that
       can fail on this screen, so the heading has to say which one did. */
    assert.ok(html.includes('Fakturu nelze vystavit'), 'the summary named the wrong act')
    assert.ok(!html.includes('Fakturu nelze uložit'), 'the summary named both acts')
  })

  /* The plain save keeps its own heading — a koncept may be put down half-written (`9c`). */
  it('still says the save failed when it was the save that failed', async () => {
    let router = await testRouter()
    let cookie = await browserWithSession(router)

    let body = new FormData()
    body.set('_csrf', await tokenFor(router, cookie))
    body.set('intent', 'save')
    body.set('issueDate', 'včera')

    let response = await router.fetch(
      new Request(`http://localhost${routes.invoices.create.href()}`, {
        body,
        headers: { cookie },
        method: 'POST',
      }),
    )

    assert.equal(response.status, 400)
    assert.ok((await response.text()).includes('Fakturu nelze uložit'))
  })
})

/*
 * `5d`: *„Tisk se nikdy nepovažuje za doručení sám o sobě; doručení potvrzuje člověk."* The print
 * landing records the one thing the app knows — that paper was asked for — and the band's press
 * records the handover as an ordinary send made in person.
 */
describe('printing is not delivery', () => {
  async function post(
    router: Awaited<ReturnType<typeof testRouter>>,
    path: string,
    fields: Record<string, string>,
  ) {
    let cookie = await browserWithSession(router)
    let body = new FormData()
    body.set('_csrf', await tokenFor(router, cookie))
    for (let [name, value] of Object.entries(fields)) body.set(name, value)

    return await router.fetch(
      new Request(`http://localhost${path}`, { body, headers: { cookie }, method: 'POST' }),
    )
  }

  /* What the band posts — see `HandoverBand`. */
  function handover(isPaid = false): Record<string, string> {
    return {
      handover: 'yes',
      intent: 'record',
      via: 'in-person',
      ...(isPaid ? { paid: 'yes' } : {}),
    }
  }

  async function printed(overrides: Partial<Invoice> = {}) {
    let { invoice, repository, router } = await aDraft({ delivery: 'print', ...overrides })
    await issue(router, invoice, { landing: 'print' })

    return { invoice, repository, router }
  }

  it('records the day on the print landing, and on no other', async () => {
    let { invoice, repository } = await printed()
    assert.notEqual((await repository.getInvoice(invoice.id))?.printedOn, null)

    let plain = await aDraft({ delivery: 'print' })
    await issue(plain.router, plain.invoice, { landing: 'plain' })
    assert.equal((await plain.repository.getInvoice(plain.invoice.id))?.printedOn, null)
  })

  it('draws the band on the doklad and on the sheet until Předáno is pressed', async () => {
    let { invoice, router } = await printed({ payment: 'bank' })
    let cookie = await browserWithSession(router)

    for (let path of [
      routes.invoices.detail.href({ id: invoice.id }),
      routes.invoices.preview.href({ id: invoice.id }),
    ]) {
      let html = await (
        await router.fetch(new Request(`http://localhost${path}`, { headers: { cookie } }))
      ).text()

      assert.ok(html.includes('Předání dokladu není zaznamenané'), `no band on ${path}`)
      assert.ok(html.includes('>Předáno osobně<'), `no Předáno osobně on ${path}`)
    }
  })

  it('records the handover as a send made in person, and the band goes', async () => {
    let { invoice, repository, router } = await printed({ payment: 'bank' })

    let response = await post(router, routes.invoices.send.href({ id: invoice.id }), handover())
    let stored = await repository.getInvoice(invoice.id)

    assert.equal(response.status, 303)
    assert.equal(stored?.status, 'sent')
    assert.equal(stored?.sentVia, 'in-person')
    /* The band carries no date: the day is the server's, whatever day the page was drawn on. */
    assert.equal(stored?.sentOn?.toString(), today().toString())
    assert.equal(stored?.history.at(-1)?.kind, 'sent')
    assert.deepEqual(stored?.payments, [])

    let detail = await router.fetch(
      new Request(`http://localhost${routes.invoices.detail.href({ id: invoice.id })}`, {
        headers: { cookie: await browserWithSession(router) },
      }),
    )
    let html = await detail.text()
    assert.ok(!html.includes('Předání dokladu není zaznamenané'), 'the band outlived the handover')
    assert.ok(html.includes('předáno osobně'), 'the tag does not say how it went')
  })

  it('records the whole amount with it where the money changes hands at the handover', async () => {
    for (let payment of ['cash', 'card'] as const) {
      let { invoice, repository, router } = await printed({ payment })

      await post(router, routes.invoices.send.href({ id: invoice.id }), handover(true))
      let stored = await repository.getInvoice(invoice.id)

      assert.equal(stored?.status, 'sent', payment)
      assert.equal(stored?.payments.length, 1, payment)
      assert.equal(stored?.payments[0]?.amount, stored?.total, payment)
      assert.equal(stored?.payments[0]?.method, payment)
      assert.equal(stored?.payments[0]?.on.toString(), today().toString(), payment)
    }
  })

  /* `7c`: *Předáno osobně — bez platby*, for the customer who takes the paper and pays later. */
  it('records the handover alone when bez platby was chosen', async () => {
    let { invoice, repository, router } = await printed({ payment: 'cash' })

    await post(router, routes.invoices.send.href({ id: invoice.id }), { ...handover(), paid: 'no' })
    let stored = await repository.getInvoice(invoice.id)

    assert.equal(stored?.status, 'sent')
    assert.equal(stored?.sentVia, 'in-person')
    assert.deepEqual(stored?.payments, [])
  })

  it('answers a second press of a lost answer without recording the handover twice', async () => {
    let { invoice, repository, router } = await printed({ payment: 'cash' })
    let path = routes.invoices.send.href({ id: invoice.id })

    await post(router, path, handover(true))
    let again = await post(router, path, handover(true))
    let stored = await repository.getInvoice(invoice.id)

    assert.equal(again.status, 303)
    assert.equal(stored?.payments.length, 1)
    assert.equal(stored?.history.filter((event) => event.kind === 'sent').length, 1)
  })

  /* The issued band's own button posts the record path; without `intent` it would be read as an
     e-mail to deliver, and the mailer this router has would throw. */
  it('records the send the issued band names without delivering anything', async () => {
    let { invoice, repository, router } = await aDraft()
    await issue(router, invoice, { landing: 'plain' })

    let response = await post(router, routes.invoices.send.href({ id: invoice.id }), {
      intent: 'record',
      sentOn: '2026-07-28',
      via: 'post',
    })

    assert.equal(response.status, 303)
    assert.equal((await repository.getInvoice(invoice.id))?.sentVia, 'post')
  })
})
