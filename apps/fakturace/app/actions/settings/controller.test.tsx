import { createAppAccountStore } from '@vednemesicnik/server-kit/app-account/connected-account.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createSettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { createAdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf, getCsrfToken } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
import { logger } from 'remix/middleware/logger'
import { createRouter } from 'remix/router'

import { createSessionStorage, EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import { createAccessGroupStore } from '../../data/access-groups.server.ts'
import { createInvoiceRepository } from '../../data/invoice-repository.server.ts'
import type { SignatureStore } from '../../data/signatures.server.ts'
import { openTestDatabase } from '../../data/test-repository.server.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { takeToasts } from '../../middleware/toasts.server.ts'
import { loadRepository, Repository } from '../../middleware/repository.server.ts'
import { loadSignatures } from '../../middleware/signatures.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import createSettingsController from './controller.tsx'
import { createRenderSettings } from './render-settings.tsx'
import { loadTestEditor, renderPages, testThemeCookie } from '../../test-middleware.server.ts'

/**
 * The settings actions, driven through the real controller and its `requireAdministrator()` —
 * because the middleware is as much the thing under test as the action is.
 *
 * ## The preference action answers two callers, and the difference is load-bearing
 *
 * A submitted form has to land somewhere, so it gets a 303. The island has already painted
 * the choice and wants nothing back, so it asks in `Accept` and gets a 204 — and that is
 * not a convenience. Every failure this route can have is *also* a redirect:
 * `requireAdministrator()` sends an expired session to the sign-in page with the same 303 the
 * success path uses. A fetch cannot see past a redirect it declines to follow, so with only
 * one shape of answer the island would report a save that never happened, move the switch,
 * and repaint — which is exactly the state `9g` forbids, because the position of the switch
 * is the whole confirmation.
 *
 * That one was caught in a browser rather than here, on the first build of the island.
 *
 * The session is seeded through a door this file opens on its own router — production has
 * no such route, and neither has any other test: the alternative was reaching into the
 * session store and writing the shape `loadEditor` reads, which would pass just as happily if
 * that shape changed.
 */

const EDITOR = {
  displayName: 'Marek Vzorový',
  email: 'marek@vednemesicnik.test',
  isAdministrator: true,
  standing: 'member' as const,
}

const SIGN_IN_PROBE = '/__seed-session'

async function testRouter() {
  /*
   * A real database, and the real session store on top of it, rather than the memory store
   * the other harnesses use: the person is written by the probe below exactly as the Google
   * callback writes them.
   */
  let database = await openTestDatabase(null)
  let repository = createInvoiceRepository(database)
  let sessions = createSessionStorage(database)

  let router = createRouter<AppContext>({
    middleware: [
      logger(),
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), sessions),
      asyncContext(),
      csrf(),
      loadTestEditor(repository),
      loadRepository(repository),
      /* Never read here — the settings controller touches none of them. They are in the stack
         because `AppContext` is what the controller is typed against, and a stack missing
         an entry cannot be handed one. */
      loadDocuments({} as InvoicePdf),
      loadMail({} as MailSend),
      loadSignatures({} as SignatureStore),
      catchProblems(),
      takeToasts(),
      loadTheme(testThemeCookie),
    ],
  })

  /*
   * Opens a session and answers with its CSRF token, optionally signing an editor into
   * it. Both halves matter separately: a request with no session at all never reaches
   * `requireAdministrator()`, because `csrf()` is router middleware and refuses it two layers
   * earlier with a 403. The interesting failure is a session that is real but carries
   * nobody — an expired authorization, a sign-out in another tab — which is what the
   * browser was in when this bug first showed itself.
   */
  router.get(SIGN_IN_PROBE, async (context) => {
    if (context.url.searchParams.get('editor') !== 'no') {
      let person = await context
        .get(Repository)
        .recordSignIn(EDITOR.email, EDITOR.displayName, Temporal.Now.instant())

      context.get(Session)?.set(EDITOR_SESSION_KEY, {
        displayName: person.displayName,
        email: person.email,
      } satisfies StoredEditor)
    }

    return new Response(getCsrfToken(context), { status: 200 })
  })

  let accessGroups = createAccessGroupStore(database)
  let administrators = createAdministratorStore(database)
  /* The harness answers that whoever is signed in administers; the store of the settings asks the
     table itself. */
  await administrators.seedFirst(EDITOR.email, Temporal.Now.instant())
  let settingsChanges = createSettingsChangeStore(database)
  let renderSettings = createRenderSettings({
    accessGroups,
    account: {
      expectedEmail: 'fakturace.app@vednemesicnik.test',
      store: createAppAccountStore(database, { key: Buffer.alloc(32) }),
    },
    administrators,
    domain: 'vednemesicnik.test',
    settingsChanges,
  })
  router.map(routes.settings, createSettingsController({ renderSettings, settingsChanges }))

  return router
}

/** The `Cookie` header of a browser with a session, signed in unless asked otherwise. */
async function browserWithSession(router: Awaited<ReturnType<typeof testRouter>>, editor = true) {
  let seeded = await router.fetch(
    new Request(`http://localhost${SIGN_IN_PROBE}${editor ? '' : '?editor=no'}`),
  )
  let setCookie = seeded.headers.get('Set-Cookie')
  assert.ok(setCookie, 'the probe route stored no session')

  return { cookie: setCookie.slice(0, setCookie.indexOf(';')), token: await seeded.text() }
}

/**
 * The same, but with the token read off the rendered screen rather than the probe.
 *
 * Worth the extra request: it is the only place that proves `/settings/invoicing` renders
 * a token the action will accept. A switch drawn outside its form, or a page that lost
 * `<CsrfField />`, looks perfectly fine until the first click.
 */
async function signedIn(router: Awaited<ReturnType<typeof testRouter>>) {
  let { cookie } = await browserWithSession(router)

  let page = await router.fetch(
    new Request(`http://localhost${routes.settings.invoicing.href()}`, { headers: { cookie } }),
  )
  assert.equal(page.status, 200)

  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await page.text())
  assert.ok(token, 'the page rendered no CSRF token')

  return { cookie, token: token[1]! }
}

async function post(
  router: Awaited<ReturnType<typeof testRouter>>,
  {
    accept,
    cookie,
    preference = 'qr',
    token,
    value,
  }: {
    accept?: string
    cookie: string
    preference?: string
    token: string
    value: string
  },
) {
  let body = new FormData()
  body.set('_csrf', token)
  body.set('preference', preference)
  body.set('value', value)

  return await router.fetch(
    new Request(`http://localhost${routes.settings.preference.href()}`, {
      body,
      headers: accept === undefined ? { cookie } : { accept, cookie },
      method: 'POST',
    }),
  )
}

describe('choosing QR platba', () => {
  /*
   * A column on the settings row and not on the person's, because a QR code is printed on a
   * document and "which person asked for it" is not something an invoice could honour.
   */
  it('stores the choice and sends a submitted form back to Fakturace', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let response = await post(router, { cookie, preference: 'qr', token, value: 'no' })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.settings.invoicing.href())

    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.invoicing.href()}`, { headers: { cookie } }),
    )
    assert.match(await page.text(), /aria-pressed="true"[^>]*name="value"[^>]*value="no"/)
  })

  it('answers the island with nothing at all', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let response = await post(router, {
      accept: 'application/json',
      cookie,
      preference: 'qr',
      token,
      value: 'no',
    })

    assert.equal(response.status, 204)
    assert.equal(response.headers.get('Location'), null)
  })

  /*
   * The whitelist is the whole of this action's safety: it writes without validating
   * anything, so what it may be asked to write has to be a closed set rather than whatever
   * key arrived. A typo must not become a silent no-op that reports success either.
   */
  it('refuses a key it was never given', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let response = await post(router, { cookie, preference: 'jazyk', token, value: 'en' })

    assert.equal(response.status, 400)
  })

  /*
   * A person's own choices have an address of their own, and a word nobody would think to try
   * writes nothing either.
   */
  it('refuses the keys of the signature page, and what an object inherits', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    for (let preference of ['theme', 'issuer-label', 'toString', 'constructor']) {
      let response = await post(router, { cookie, preference, token, value: 'no' })
      assert.equal(response.status, 400, preference)
    }

    /* Nothing was written on the way to being refused. */
    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.invoicing.href()}`, { headers: { cookie } }),
    )
    assert.match(await page.text(), /aria-pressed="true"[^>]*name="value"[^>]*value="yes"/)
  })

  /*
   * The failure the island could not otherwise see. A session with nobody in it still carries a
   * CSRF token, so the POST gets past `csrf()` and is turned away by `requireAdministrator()` — with a
   * **303**, the same status a submitted form gets for a stored choice. Asking for a 204 is what
   * makes these two distinguishable to a `fetch`, and refusing to follow the redirect is what
   * keeps the sign-in page it points at from reporting `ok` on its behalf.
   */
  it('turns a session with no editor away with a redirect, never a 204', async () => {
    let router = await testRouter()
    let { cookie, token } = await browserWithSession(router, false)

    let response = await post(router, { accept: 'application/json', cookie, token, value: 'no' })

    assert.equal(response.status, 303)
    assert.match(response.headers.get('Location') ?? '', /^\/sign-in\//)
  })

  /* And with no session at all it never even gets that far — `csrf()` is two layers up. */
  it('refuses a post carrying no session', async () => {
    let response = await post(await testRouter(), {
      accept: 'application/json',
      cookie: '',
      token: 'whatever',
      value: 'no',
    })

    assert.equal(response.status, 403)
  })
})

describe('saving a section', () => {
  async function save(
    router: Awaited<ReturnType<typeof testRouter>>,
    cookie: string,
    token: string,
    path: string,
    fields: Record<string, string>,
  ) {
    let body = new FormData()
    body.set('_csrf', token)
    for (let [name, value] of Object.entries(fields)) body.set(name, value)

    return await router.fetch(
      new Request(`http://localhost${path}`, { body, headers: { cookie }, method: 'POST' }),
    )
  }

  /*
   * `9g` gives every section with a button the same text, because which one was saved is
   * what the heading says. Four sections naming the same act four ways would be four
   * strings to keep in step and one more thing for a reader to wonder about.
   */
  it('says the same thing whichever section it was', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let sections: [string, Record<string, string>][] = [
      [routes.settings.saveOrganization.href(), { 'supplier.name': 'Spolek Příklad 5' }],
      [routes.settings.saveEmail.href(), { 'invoice.emailTemplate': 'Dobrý den,' }],
      [routes.settings.saveCodeLists.href(), { units: 'ks\nhod' }],
    ]

    for (let [path, fields] of sections) {
      let response = await save(router, cookie, token, path, fields)
      assert.equal(response.status, 303, path)
      assert.equal(response.headers.get('Location'), path, path)

      let landed = await router.fetch(
        new Request(`http://localhost${path}`, { headers: { cookie } }),
      )
      assert.match(await landed.text(), /Nastavení uloženo/, path)
    }
  })

  /*
   * The failure the split could have introduced, proven end to end rather than in the
   * domain alone: a section posts only its own fields, so a save that read the whole form
   * would blank every field the screen never drew.
   */
  it('leaves the sections it did not show alone', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let before = await router.fetch(
      new Request(`http://localhost${routes.settings.email.href()}`, { headers: { cookie } }),
    )
    let template = /name="invoice\.emailTemplate"[^>]*>([\s\S]*?)<\/textarea>/.exec(
      await before.text(),
    )
    assert.ok(template?.[1], 'the e-mail section drew no template to begin with')

    await save(router, cookie, token, routes.settings.saveOrganization.href(), {
      'supplier.name': 'Spolek Příklad 5',
    })

    let after = await router.fetch(
      new Request(`http://localhost${routes.settings.email.href()}`, { headers: { cookie } }),
    )
    assert.match(await after.text(), new RegExp(template[1].slice(0, 20)))
  })

  /*
   * Asserted on every section at once: a save answers the section
   * it was fired from with a `303` back to it, so the reader is standing where they were and
   * the field they just edited is the one they were looking at. Without the attribute the
   * runtime opens that answer at the top, as though it were a screen somebody arrived at.
   */
  it('keeps the reader beside the field they edited', async () => {
    let router = await testRouter()
    let { cookie } = await signedIn(router)

    let sections: [string, string][] = [
      [routes.settings.organization.href(), routes.settings.saveOrganization.href()],
      [routes.settings.invoicing.href(), routes.settings.saveInvoicing.href()],
      [routes.settings.email.href(), routes.settings.saveEmail.href()],
      [routes.settings.codeLists.href(), routes.settings.saveCodeLists.href()],
    ]

    for (let [path, save] of sections) {
      let page = await router.fetch(new Request(`http://localhost${path}`, { headers: { cookie } }))
      let form = new RegExp(`<form[^>]*action="${save}"[^>]*>`).exec(await page.text())

      assert.ok(form, `${path} drew no form posting to ${save}`)
      assert.match(form[0], /data-rmx-reset-scroll="false"/, path)
    }
  })
})
