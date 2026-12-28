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
import { createInMemoryInvoiceRepository } from '../../data/in-memory-invoice-repository.server.ts'
import type { Invoice } from '../../domain/invoice.ts'
import type { InvoiceFormValues } from '../../domain/invoice-form.ts'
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
import { AUTOSAVE_INTENT } from '../../ui/invoice-actions.ts'
import controller from './controller.tsx'

/**
 * The koncept form writing itself, on the two handlers that already save one.
 *
 * What these are for is the half a screen test cannot see: the intent answers with **data**
 * rather than a page, and it has to write exactly what the button writes. So they check the
 * answer's shape, the row that appears, and the two refusals — the invoice that is past being
 * a koncept, and the values that cannot be a row at all.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

function testRouter(
  state = createSeedState(),
  repository = createInMemoryInvoiceRepository(state),
) {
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
      /* Never reached: an autosave writes a koncept, which files no document and sends nothing.
         They are here because `AppContext` is what the controller is typed against. */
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

/** A signed-in browser: the session cookie the probe route hands out. */
async function browserWithSession(router: ReturnType<typeof testRouter>) {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

/**
 * The island's own request: the form's fields, the token read off the rendered page, and
 * `Content-Type: application/x-www-form-urlencoded` — which is what it sends so the exit write
 * stays inside what `keepalive` carries.
 */
async function autosave(
  router: ReturnType<typeof testRouter>,
  { action, values }: { action: string; values: InvoiceFormValues },
) {
  let cookie = await browserWithSession(router)

  let form = await router.fetch(
    new Request(`http://localhost${routes.invoices.new.href()}`, { headers: { cookie } }),
  )
  assert.equal(form.status, 200)

  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await form.text())
  assert.ok(token, 'the invoice form rendered no CSRF token')

  let fields = new URLSearchParams()
  for (let [name, value] of toFormData(values)) {
    if (typeof value === 'string') fields.append(name, value)
  }
  fields.set('_csrf', token[1]!)
  fields.set('intent', AUTOSAVE_INTENT)

  return await router.fetch(
    new Request(`http://localhost${action}`, {
      body: fields.toString(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie },
      method: 'POST',
    }),
  )
}

function aStoredDraft(): Invoice {
  let draft = createSeedState().invoices.find((invoice) => invoice.number === null)
  assert.ok(draft, 'the fixtures no longer contain a draft')

  return draft
}

function anIssuedInvoice(): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.status === 'issued')
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return issued
}

async function draftsIn(
  repository: ReturnType<typeof createInMemoryInvoiceRepository>,
  year: number,
) {
  return (await repository.listInvoices(year)).filter((invoice) => invoice.number === null)
}

describe('the koncept form writing itself', () => {
  it('creates the koncept on the first write and answers with its address', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let draft = aStoredDraft()
    let values = { ...toFormValues(draft), note: 'Rozepsáno' }
    let before = await draftsIn(repository, draft.issueDate.year)

    let response = await autosave(router, {
      action: routes.invoices.create.href(),
      values,
    })

    assert.equal(response.status, 200)
    let written = (await response.json()) as { action: string; savedAt: string }

    let after = await draftsIn(repository, draft.issueDate.year)
    assert.equal(after.length, before.length + 1, 'the first write left no koncept behind')

    let created = after.find((invoice) => !before.some((each) => each.id === invoice.id))
    assert.ok(created, 'the store gained no koncept this write could have made')
    assert.equal(created.note, 'Rozepsáno')
    assert.equal(
      written.action,
      routes.invoices.update.href({ id: created.id }),
      'the answer pointed the form somewhere other than the koncept it just made',
    )
    assert.ok(Date.parse(written.savedAt) > 0, 'the answer carried no moment to draw')
  })

  it('writes into the koncept it was given, and makes no second one', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let draft = aStoredDraft()
    let before = await draftsIn(repository, draft.issueDate.year)

    let response = await autosave(router, {
      action: routes.invoices.update.href({ id: draft.id }),
      values: { ...toFormValues(draft), note: 'Ještě to promyslím' },
    })

    assert.equal(response.status, 200)
    assert.equal(
      (await draftsIn(repository, draft.issueDate.year)).length,
      before.length,
      'a write into an existing koncept made a second one',
    )
    assert.equal((await repository.getInvoice(draft.id))?.note, 'Ještě to promyslím')
  })

  /* `9c`: *„Koncept se uloží i s chybami."* The autosave takes the same path the koncept's own
     save takes, so what stops that one stops this one and nothing else does. */
  it('stores a koncept that would not pass validation', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let draft = aStoredDraft()

    let response = await autosave(router, {
      action: routes.invoices.update.href({ id: draft.id }),
      values: { ...toFormValues(draft), customer: { ...toFormValues(draft).customer, name: '' } },
    })

    assert.equal(response.status, 200)
    assert.equal(
      (await repository.getInvoice(draft.id))?.customer.name,
      '',
      'the gap was refused, so whoever left it keeps nothing',
    )
  })

  /* The guard that keeps a version per field from ever being possible: past the koncept, every
     save writes history and re-files the document, so the intent is refused outright. */
  it('refuses an invoice that is no longer a koncept, and writes nothing', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let issued = anIssuedInvoice()

    let response = await autosave(router, {
      action: routes.invoices.update.href({ id: issued.id }),
      values: { ...toFormValues(issued), note: 'Tohle se zapsat nesmí' },
    })

    assert.equal(response.status, 409)
    assert.equal((await repository.getInvoice(issued.id))?.note, issued.note)
  })

  it('refuses values that cannot be a row at all, and creates nothing', async () => {
    let repository = createInMemoryInvoiceRepository(createSeedState())
    let router = testRouter(undefined, repository)
    let draft = aStoredDraft()
    let before = await draftsIn(repository, draft.issueDate.year)

    let response = await autosave(router, {
      action: routes.invoices.create.href(),
      values: { ...toFormValues(draft), issueDate: 'předevčírem' },
    })

    assert.equal(response.status, 400)
    assert.equal(
      (await draftsIn(repository, draft.issueDate.year)).length,
      before.length,
      'a date nobody can read still founded a koncept',
    )
  })
})
