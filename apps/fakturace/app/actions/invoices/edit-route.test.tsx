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

import { EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import type { DocumentVersion } from '../../domain/document-version.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { editMode } from '../../domain/invoice.ts'
import type { InvoiceFormValues } from '../../domain/invoice-form.ts'
import { toFormData, toFormValues } from '../../domain/invoice-form.ts'
import { namedAuthor } from '../../domain/person.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { takeToasts } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import controller from './controller.tsx'
import {
  loadTestEditor,
  onlyPerson,
  renderPages,
  testThemeCookie,
} from '../../test-middleware.server.ts'

/**
 * Editing an invoice that already has a number, through the real routes: what the band above
 * the form says in each of the two states that reach it, and when a save files a version.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const SIGN_IN_PROBE = '/__seed-session'

const ON_SENDING_OPEN =
  'Pokud se změnily údaje na dokladu, uložením vznikne jeho nová verze. Fakturu lze poté odeslat z detailu.'

const ON_SENDING_OWED =
  'Pokud se změnily údaje na dokladu, uložením vznikne jeho nová verze. Fakturu je poté potřeba znovu odeslat z detailu.'

async function testRouter(repository: InvoiceRepository) {
  let renders = { count: 0 }

  let pdf: InvoicePdf = {
    async fetchPdf() {
      throw new Error('saving an edit never fetches a filed document')
    },
    async render() {
      renders.count += 1
      return {
        fileId: 'drive-1',
        fileUrl: 'https://drive.example/1',
        ok: true,
        sha256: 'b'.repeat(64),
      }
    },
  }

  let router = createRouter<AppContext>({
    middleware: [
      logger(),
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadTestEditor(onlyPerson(EDITOR)),
      loadRepository(repository),
      loadDocuments(pdf),
      loadMail({} as MailSend),
      catchProblems(),
      takeToasts(),
      loadTheme(testThemeCookie),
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

  return { renders, router }
}

type TestRouter = Awaited<ReturnType<typeof testRouter>>['router']

async function browserWithSession(router: TestRouter) {
  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

async function editPage(router: TestRouter, invoice: Invoice, cookie?: string) {
  cookie ??= await browserWithSession(router)
  let response = await router.fetch(
    new Request(`http://localhost${routes.invoices.edit.href({ id: invoice.id })}`, {
      headers: { cookie },
    }),
  )

  assert.equal(response.status, 200)
  return await response.text()
}

/** The edit form's own `Uložit změny`, with the token read off the rendered form. */
async function save(router: TestRouter, invoice: Invoice, values: InvoiceFormValues) {
  let cookie = await browserWithSession(router)
  let html = await editPage(router, invoice, cookie)
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(html)
  assert.ok(token, 'the edit form rendered no CSRF token')

  let body = toFormData(values)
  body.set('_csrf', token[1]!)
  body.set('intent', 'save')

  return await router.fetch(
    new Request(`http://localhost${routes.invoices.update.href({ id: invoice.id })}`, {
      body,
      headers: { cookie },
      method: 'POST',
    }),
  )
}

/*
 * The fixtures file nothing, so the invoice is given the version its issuing would have left.
 * `snapshot` is what that render printed; a test that wants a stale document passes one.
 */
async function seeded(
  pick: (state: ReturnType<typeof createSeedState>) => Invoice,
  snapshot?: Invoice,
) {
  let state = createSeedState()
  let picked = pick(state)
  let filed: DocumentVersion = {
    createdAt: Temporal.Instant.from('2026-08-01T09:00:00+02:00'),
    createdBy: namedAuthor(EDITOR.displayName),
    fileId: 'drive-1',
    fileName: `faktura-${picked.number ?? ''}.pdf`,
    fileUrl: 'https://drive.example/1',
    id: 'version-1',
    invoiceId: picked.id,
    sha256: 'f'.repeat(64),
    sizeBytes: 84_000,
    snapshot: { ...(snapshot ?? picked), versions: [] },
    versionNumber: 1,
  }
  let invoice: Invoice = { ...picked, versions: [filed] }

  let repository = await createTestRepository({
    ...state,
    invoices: state.invoices.map((each) => (each.id === invoice.id ? invoice : each)),
  })

  return { invoice, repository, ...(await testRouter(repository)) }
}

function toSend(state: ReturnType<typeof createSeedState>): Invoice {
  let issued = state.invoices.find(
    (invoice) => invoice.status === 'issued' && editMode(invoice) === 'recorded',
  )
  assert.ok(issued, 'the fixtures no longer contain an issued invoice nobody has yet')
  return issued
}

function returned(state: ReturnType<typeof createSeedState>): Invoice {
  let sent = state.invoices.find((invoice) => invoice.status === 'sent')
  assert.ok(sent, 'the fixtures no longer contain a sent invoice')

  /* Without payments, because `returnForCorrection` refuses a paid invoice and the fixture should
     be one the act could have produced. */
  return {
    ...sent,
    payments: [],
    returnedForCorrection: {
      actKey: null,
      on: Temporal.PlainDate.from('2026-08-02'),
      reason: 'chybí číslo objednávky',
    },
  }
}

async function versionsOf(repository: InvoiceRepository, id: string) {
  return (await repository.getInvoice(id))?.versions.length
}

describe('the band above the edit form', () => {
  it('says what the save does and that sending is still open, on an invoice nobody has yet', async () => {
    let { invoice, router } = await seeded(toSend)
    let html = await editPage(router, invoice)

    assert.ok(html.includes(ON_SENDING_OPEN), 'the K odeslání band is missing')
    assert.ok(!html.includes('vystavenou'), 'the band still names the state by an adjective')
  })

  it('names sending again as the step owed, on an invoice returned for correction', async () => {
    let { invoice, router } = await seeded(returned)
    let html = await editPage(router, invoice)

    assert.ok(html.includes(ON_SENDING_OWED), 'the K opravě band is missing')
    assert.ok(!html.includes(ON_SENDING_OPEN), 'a returned invoice reads as one never sent')
  })
})

describe('saving an issued invoice, and the version it files', () => {
  it('files no version when the save changed nothing', async () => {
    let { invoice, renders, repository, router } = await seeded(toSend)

    let response = await save(router, invoice, toFormValues(invoice))

    assert.equal(response.status, 303)
    assert.equal(renders.count, 0, 'an unchanged save paid for a render')
    assert.equal(await versionsOf(repository, invoice.id), 1)
  })

  it('files a new version when the save changed what the document prints', async () => {
    let { invoice, renders, repository, router } = await seeded(toSend)

    let response = await save(router, invoice, { ...toFormValues(invoice), orderNumber: 'OBJ-7' })

    assert.equal(response.status, 303)
    assert.equal(renders.count, 1)
    assert.equal(await versionsOf(repository, invoice.id), 2)
  })

  /* The version above has to stand in the history beside the edit that made it —
     `07 Vystavení a historie` → **Historie**: *„řádek důsledku bez činu je chyba ve verzování"*. */
  it('writes the edit that made the version, even for a field only the document prints', async () => {
    let { invoice, repository, router } = await seeded(toSend)

    await save(router, invoice, { ...toFormValues(invoice), orderNumber: 'OBJ-7' })

    let edits = ((await repository.getInvoice(invoice.id))?.history ?? []).filter(
      (event) => event.kind === 'edited',
    )
    assert.equal(edits.length, 1, 'a new version stands without the edit that made it')
    assert.match(edits[0]!.detail, /^číslo objednávky: .+ → OBJ-7$/)
  })

  it('files the version a failed render left missing, even on a save that changed nothing', async () => {
    let state = createSeedState()
    let stale = { ...toSend(state), orderNumber: 'OBJ-STARÉ' }
    let { invoice, renders, repository, router } = await seeded(toSend, stale)

    let response = await save(router, invoice, toFormValues(invoice))

    assert.equal(response.status, 303)
    assert.equal(renders.count, 1, 'the stale document was left standing')
    assert.equal(await versionsOf(repository, invoice.id), 2)
  })
})
