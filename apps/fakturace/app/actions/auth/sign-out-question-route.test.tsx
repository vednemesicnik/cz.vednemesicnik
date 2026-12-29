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

import {
  createChooseAccountCookie,
  createSignedInUntilCookie,
  EDITOR_SESSION_KEY,
} from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createTestRepository } from '../../data/test-repository.server.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { loadRepository } from '../../middleware/repository.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { takeToasts } from '../../middleware/toasts.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import createAuthController from './controller.tsx'
import {
  TEST_ENVIRONMENT,
  loadTestEditor,
  onlyPerson,
  renderPages,
  testThemeCookie,
} from '../../test-middleware.server.ts'

/**
 * Leaving asked at its own address, driven through the real routes.
 *
 * `10a` (90 Adresy a routování) gives `/sign-out` a `GET` beside its `POST`, which is what finally
 * makes leaving a path rather than a value belonging to no route. The one thing that is only
 * true here: this controller carries no `requireEditor()`, because `signIn` has to answer a
 * stranger — so the question has to turn one away itself, and a page asking a signed-out reader
 * whether they want to sign out is exactly what nothing else would catch.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const SIGN_IN_PROBE = '/__seed-session'

/** Leaving touches neither, and the controller's context is typed as having both. */
const PDF = {} as InvoicePdf

async function testRouter() {
  let router = createRouter<AppContext>({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
      loadTestEditor(onlyPerson(EDITOR)),
      loadRepository(await createTestRepository()),
      loadDocuments(PDF),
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

  router.map(
    routes.auth,
    createAuthController({
      chooseAccount: createChooseAccountCookie(TEST_ENVIRONMENT),
      domain: 'vednemesicnik.test',
      isGoogleConfigured: true,
      signedInUntil: createSignedInUntilCookie(TEST_ENVIRONMENT),
    }),
  )

  return router
}

/**
 * Opens a session, with the editor in it or without.
 *
 * Both halves matter: a request with no session at all never reaches this handler, because
 * `csrf()` is router middleware and refuses it two layers earlier. What the redirect is for is
 * a session that is real and carries nobody — an expired authorization, a sign-out in another
 * tab — which is the state a kept link lands in.
 */
async function sessionFor(
  router: Awaited<ReturnType<typeof testRouter>>,
  who: 'editor' | 'nobody',
): Promise<string> {
  let opened = await router.fetch(
    new Request(`http://localhost${who === 'editor' ? SIGN_IN_PROBE : routes.auth.signIn.href()}`),
  )
  let setCookie = opened.headers.get('Set-Cookie')
  assert.ok(setCookie, 'nothing opened a session')

  return setCookie.slice(0, setCookie.indexOf(';'))
}

async function askToLeave(who: 'editor' | 'nobody' = 'editor'): Promise<Response> {
  let router = await testRouter()
  let cookie = await sessionFor(router, who)

  return await router.fetch(
    new Request(`http://localhost${routes.auth.askSignOut.href()}`, { headers: { cookie } }),
  )
}

describe('leaving asked at its own address', () => {
  it('asks the signed-in person, and posts back to that same path', async () => {
    let response = await askToLeave()
    let html = await response.text()

    assert.equal(response.status, 200)
    assert.ok(html.includes('Odhlásit se z fakturace?'), 'the question the design drew is missing')
    assert.ok(html.includes(EDITOR.email), 'the question does not name who is leaving')
    assert.ok(
      html.includes(`<form action="${routes.auth.signOut.href()}"`),
      'the answer posts somewhere other than the address it was asked at',
    )
  })

  it('draws it as a page and not as a card', async () => {
    let html = await (await askToLeave()).text()

    assert.ok(html.includes('<main'), 'the question did not arrive as a page')
    assert.ok(!html.includes('role="dialog"'), 'the page drew the card instead of its content')
    assert.ok(!html.includes('<div inert'), 'a page with no card over it went inert')
  })

  /* Nobody signed in has nothing to be asked, and the sign-in screen is the honest answer —
     not a question about a session that does not exist. */
  it('sends a signed-out reader to the sign-in page instead', async () => {
    let response = await askToLeave('nobody')

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.auth.signIn.href())
  })
})
