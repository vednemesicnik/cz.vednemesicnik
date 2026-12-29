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
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import type { Invoice } from '../../domain/invoice.ts'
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
 * The note's own address, driven through the real routes.
 *
 * One path answering two questions: `GET` hands back the region the doklad's frame hangs on,
 * and `POST` writes the note and then answers whoever asked in the terms they asked in. What
 * these hold down is that pair, because each half has a caller that breaks silently — a `GET`
 * that started drawing a whole page would put a second document inside the frame, and a `POST`
 * that always redirected to the doklad would carry anybody writing from the table off it.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

/** The note's route touches neither, and the controller's context is typed as having both. */
const PDF = {} as InvoicePdf

async function testRouter(given?: InvoiceRepository) {
  let repository = given ?? (await createTestRepository())
  let router = createRouter<AppContext>({
    middleware: [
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

/** The token off the panel's own form, which is the one this action takes. */
async function tokenFor(
  router: Awaited<ReturnType<typeof testRouter>>,
  cookie: string,
  invoice: Invoice,
) {
  let page = await router.fetch(
    new Request(`http://localhost${routes.invoices.detail.href({ id: invoice.id })}`, {
      headers: { cookie },
    }),
  )
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await page.text())
  assert.ok(token, 'the doklad rendered no CSRF token')

  return token[1]!
}

/** The fixtures' issued invoice, and the store it came from. */
async function anInvoice(overrides: Partial<Invoice> = {}) {
  let state = createSeedState()
  let issued = state.invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  let invoice = { ...issued, ...overrides }
  let repository = await createTestRepository({
    ...state,
    invoices: state.invoices.map((each) => (each.id === invoice.id ? invoice : each)),
  })

  return { invoice, repository, router: await testRouter(repository) }
}

async function saveNote(
  router: Awaited<ReturnType<typeof testRouter>>,
  invoice: Invoice,
  { accept, from, note }: { accept?: string; from?: string; note: string },
) {
  let cookie = await browserWithSession(router)
  let body = new FormData()
  body.set('_csrf', await tokenFor(router, cookie, invoice))
  body.set('internalNote', note)
  if (from !== undefined) body.set('from', from)

  let headers: Record<string, string> = { cookie }
  if (accept !== undefined) headers['Accept'] = accept

  return await router.fetch(
    new Request(`http://localhost${routes.invoices.saveNote.href({ id: invoice.id })}`, {
      body,
      headers,
      method: 'POST',
    }),
  )
}

describe('the note as a region of its own', () => {
  it('hands back the row and nothing around it', async () => {
    let { invoice, router } = await anInvoice({ internalNote: 'Volat Vzorové, platí až po komisi' })
    let cookie = await browserWithSession(router)

    let response = await router.fetch(
      new Request(`http://localhost${routes.invoices.note.href({ id: invoice.id })}`, {
        headers: { cookie },
      }),
    )
    let html = await response.text()

    assert.equal(response.status, 200)
    assert.ok(html.includes('Volat Vzorové, platí až po komisi'), 'the note itself is missing')
    assert.ok(html.includes('Interní poznámka'), 'the label the row is read by is missing')
    /* A frame's content, so nothing that makes a page: a `<main>` here would put a second
       document inside the first, and the styles the row needs still travel with it. */
    assert.ok(!html.includes('<main'), 'the region drew a whole page')
    assert.ok(html.includes('<style'), 'the row arrived without the styles it is drawn with')
  })

  it('has nothing to draw for a document that does not exist', async () => {
    let { router } = await anInvoice()
    let cookie = await browserWithSession(router)

    let response = await router.fetch(
      new Request(`http://localhost${routes.invoices.note.href({ id: 'nic-takoveho' })}`, {
        headers: { cookie },
      }),
    )

    assert.equal(response.status, 404)
  })
})

describe('what a saved note answers', () => {
  it('writes the note and says nothing else to the island', async () => {
    let { invoice, repository, router } = await anInvoice({ internalNote: '' })

    let response = await saveNote(router, invoice, {
      accept: 'application/json',
      note: 'Platí až po komisi',
    })

    assert.equal(response.status, 204)
    assert.equal((await repository.getInvoice(invoice.id))?.internalNote, 'Platí až po komisi')
  })

  it('sends a submitted form back to the doklad when nothing says otherwise', async () => {
    let { invoice, router } = await anInvoice({ internalNote: '' })

    let response = await saveNote(router, invoice, { note: 'Platí až po komisi' })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.invoices.detail.href({ id: invoice.id }))
  })

  /*
   * The half design asked for by name: *„aby uložení ze seznamu neodneslo člověka na detail"*.
   * The filter travels with the address, because a table that answers a save by forgetting
   * what it was showing is the same loss in a different place.
   */
  it('sends it back to the table it was written in, filter and all', async () => {
    let { invoice, router } = await anInvoice({ internalNote: '' })
    let list = `${routes.invoices.index.href()}?year=2026&status=unpaid`

    let response = await saveNote(router, invoice, { from: list, note: 'Platí až po komisi' })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), list)
  })

  /*
   * The address travelled through the browser, so it is a claim and not a destination until it
   * has been checked. Anything that is not one of this section's own screens is not one.
   */
  for (let [name, from] of [
    ['another origin', 'https://external.test/invoices/issued'],
    ['a protocol-relative address', '//external.test/invoices/issued'],
    ['a screen outside the section', '/settings/account'],
  ] as const) {
    it(`refuses ${name} and lands on the doklad`, async () => {
      let { invoice, router } = await anInvoice({ internalNote: '' })

      let response = await saveNote(router, invoice, { from, note: 'Platí až po komisi' })

      assert.equal(response.status, 303)
      assert.equal(
        response.headers.get('Location'),
        routes.invoices.detail.href({ id: invoice.id }),
      )
    })
  }
})
