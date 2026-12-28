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
 * *Smazat* asked at its own address, driven through the real routes.
 *
 * `10a` (90 Adresy a routování) lists `/customers/:id/delete` beside the invoice acts, and the same
 * two claims hold: the question stands at the address its answer posts to, and on a page it is
 * the content and not the card. What is particular here is that three of the four answers
 * **refuse** — so the page has to be reachable and useful without a confirm on it at all, which
 * is the shape a footer built around one button would quietly get wrong.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

/** Nothing here touches either, and the controller's context is typed as having both. */
const PDF = {} as InvoicePdf

/** The fixtures' one customer nobody billed, and one they did. */
const DELETABLE = 'c8'
const HELD_BY_INVOICES = 'c1'

function testRouter() {
  let router = createRouter<AppContext>({
    middleware: [
      render(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadAuth(async () => ({ allowed: true, editor: EDITOR })),
      loadRepository(createInMemoryInvoiceRepository(createSeedState())),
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

  router.map(routes.customers, controller)

  return router
}

async function askAbout(id: string): Promise<Response> {
  let router = testRouter()
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')
  let cookie = setCookie.slice(0, setCookie.indexOf(';'))

  return await router.fetch(
    new Request(`http://localhost${routes.customers.askDelete.href({ id })}`, {
      headers: { cookie },
    }),
  )
}

describe('Smazat asked at its own address', () => {
  it('asks about a customer nobody billed, and posts back to that same path', async () => {
    let response = await askAbout(DELETABLE)
    let html = await response.text()

    assert.equal(response.status, 200)
    assert.ok(html.includes('Smazat odběratele'), 'the confirm the design drew is missing')
    assert.ok(
      html.includes(`<form action="${routes.customers.delete.href({ id: DELETABLE })}"`),
      'the answer posts somewhere other than the address it was asked at',
    )
  })

  /*
   * *„Zákaz s cestou dál."* The refusal counts what holds the record and offers archiving, and
   * the act it posts to is therefore not the one the address names — which is the whole reason
   * the page cannot assume its confirm goes back where it came from.
   */
  it('refuses for a customer with invoices, and offers the archive instead', async () => {
    let response = await askAbout(HELD_BY_INVOICES)
    let html = await response.text()

    assert.equal(response.status, 200)
    assert.ok(html.includes('Tohoto odběratele smazat nelze'), 'the refusal is missing')
    assert.ok(
      html.includes(`<form action="${routes.customers.archive.href({ id: HELD_BY_INVOICES })}"`),
      'the refusal left the reader with nothing to press',
    )
  })

  it('draws the question as a page and not as a card', async () => {
    let html = await (await askAbout(DELETABLE)).text()

    assert.ok(html.includes('<main'), 'the question did not arrive as a page')
    assert.ok(html.includes('Odběratelé'), 'the section is missing from the trail')
    assert.ok(!html.includes('role="dialog"'), 'the page drew the card instead of its content')
    assert.ok(!html.includes('<div inert'), 'a page with no card over it went inert')
  })

  it('has no question to draw about a customer that does not exist', async () => {
    assert.equal((await askAbout('nikdo-takovy')).status, 404)
  })
})
