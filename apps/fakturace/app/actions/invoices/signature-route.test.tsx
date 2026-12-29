import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { describe, it } from 'remix/test'

import { AUTHORIZATION_TTL_MS, EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createSeedState } from '../../data/fixtures.server.ts'
import { openTestStore } from '../../data/test-repository.server.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadAuth } from '../../middleware/auth.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { render } from '../../middleware/render.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { loadSignatures } from '../../middleware/signatures.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { takeToasts } from '../../middleware/toasts.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import controller from './controller.tsx'

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }
const FIRST_IMAGE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
const SECOND_IMAGE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 2])
const SIGN_IN_PROBE = '/__seed-session'

/** The image as the document given to the converter carries it. */
function embedded(image: Uint8Array): string {
  return `data:image/png;base64,${Buffer.from(image).toString('base64')}`
}

/** The invoices' routes with somebody signed in who has a signature, and what was rendered. */
async function signedInWithSignature() {
  let { repository, signatures } = await openTestStore(createSeedState())
  let person = await repository.recordSignIn(
    EDITOR.email,
    EDITOR.displayName,
    Temporal.Now.instant(),
  )

  async function sign(image: Uint8Array) {
    let key = await signatures.store(image)
    await repository.savePersonSignature(person.id, { fileName: 'podpis.png', key })
  }
  await sign(FIRST_IMAGE)

  let rendered: string[] = []
  let pdf: InvoicePdf = {
    async fetchPdf() {
      throw new Error('neither act fetches a filed document')
    },
    async render(document) {
      rendered.push(document.html)
      return {
        fileId: `drive-${rendered.length}`,
        fileUrl: `https://drive.example/${rendered.length}`,
        ok: true,
        sha256: 'b'.repeat(64),
      }
    },
  }

  let router = createRouter<AppContext>({
    middleware: [
      render(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadAuth(async () => ({ allowed: true, editor: EDITOR })),
      loadRepository(repository),
      loadSignatures(signatures),
      loadDocuments(pdf),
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
      id: person.id,
    } satisfies StoredEditor)
    return new Response(null, { status: 204 })
  })
  router.map(routes.invoices, controller)

  let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
  let cookie = seeded.headers.get('Set-Cookie')?.split(';')[0]
  assert.ok(cookie, 'the probe route stored no session')
  let form = await router.fetch(
    new Request(`http://localhost${routes.invoices.new.href()}`, { headers: { cookie } }),
  )
  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await form.text())?.[1]
  assert.ok(token, 'the invoice form rendered no CSRF token')

  async function press(path: string) {
    let body = new FormData()
    body.set('_csrf', token!)
    let response = await router.fetch(
      new Request(`http://localhost${path}`, {
        body,
        headers: { cookie: cookie! },
        method: 'POST',
      }),
    )
    assert.equal(response.status, 303)
  }

  return { press, rendered, repository, sign }
}

describe('the signature on the PDF', () => {
  it('is the one the invoice was issued with, also when it is made again after a new upload', async () => {
    let { press, rendered, repository, sign } = await signedInWithSignature()
    let draft = createSeedState().invoices.find((invoice) => invoice.number === null)
    assert.ok(draft, 'the fixtures no longer contain a draft')

    await press(routes.invoices.issue.href({ id: draft.id }))
    await sign(SECOND_IMAGE)
    await press(routes.invoices.refileDocument.href({ id: draft.id }))

    assert.equal(rendered.length, 2)
    for (let html of rendered) {
      assert.ok(html.includes(embedded(FIRST_IMAGE)), 'the document lost the signature')
      assert.ok(!html.includes(embedded(SECOND_IMAGE)), 'the document took the new signature')
    }
    assert.equal((await repository.getInvoice(draft.id))?.versions.length, 2)
  })
})
