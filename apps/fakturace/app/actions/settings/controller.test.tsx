import * as assert from '@vednemesicnik/server-kit/assert.ts'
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
import { createInvoiceRepository } from '../../data/invoice-repository.server.ts'
import { createSignatureStore, signatureKey } from '../../data/signatures.server.ts'
import { openTestDatabase } from '../../data/test-repository.server.ts'
import { createFakeGasServices } from '../../gas/fake-services.server.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { takeToasts } from '../../middleware/toasts.server.ts'
import { loadRepository, Repository } from '../../middleware/repository.server.ts'
import { loadSignatures, Signatures } from '../../middleware/signatures.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import createSettingsController from './controller.tsx'
import { loadTestEditor, renderPages, testThemeCookie } from '../../test-middleware.server.ts'

/**
 * The settings actions, driven through the real controller and its `requireEditor()` —
 * because the middleware is as much the thing under test as the action is.
 *
 * ## The preference action answers two callers, and the difference is load-bearing
 *
 * A submitted form has to land somewhere, so it gets a 303. The island has already painted
 * the choice and wants nothing back, so it asks in `Accept` and gets a 204 — and that is
 * not a convenience. Every failure this route can have is *also* a redirect:
 * `requireEditor()` sends an expired session to the sign-in page with the same 303 the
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

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

/** The first bytes of a PNG, which is all the store and the upload look at. */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02])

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
      /* Never read here — the settings controller touches neither. They are in the stack
         because `AppContext` is what the controller is typed against, and a stack missing
         an entry cannot be handed one. */
      loadDocuments({} as InvoicePdf),
      loadMail({} as MailSend),
      loadSignatures(createSignatureStore(database)),
      catchProblems(),
      takeToasts(),
      loadTheme(testThemeCookie),
    ],
  })

  /*
   * Opens a session and answers with its CSRF token, optionally signing an editor into
   * it. Both halves matter separately: a request with no session at all never reaches
   * `requireEditor()`, because `csrf()` is router middleware and refuses it two layers
   * earlier with a 403. The interesting failure is a session that is real but carries
   * nobody — an expired authorization, a sign-out in another tab — which is what the
   * browser was in when this bug first showed itself.
   */
  router.get(SIGN_IN_PROBE, async (context) => {
    if (context.url.searchParams.get('editor') !== 'no') {
      let person = await context
        .get(Repository)
        .recordSignIn(EDITOR.email, EDITOR.displayName, Temporal.Now.instant())

      // A signature already uploaded, for the cases about showing and removing one.
      if (context.url.searchParams.has('signature')) {
        let key = await context.get(Signatures).store(PNG)
        await context
          .get(Repository)
          .savePersonSignature(person.id, { fileName: 'podpis.png', key })
      }

      context.get(Session)?.set(EDITOR_SESSION_KEY, {
        displayName: person.displayName,
        email: person.email,
      } satisfies StoredEditor)
    }

    return new Response(getCsrfToken(context), { status: 200 })
  })

  router.map(
    routes.settings,
    createSettingsController({
      backup: createFakeGasServices().backup,
      themeCookie: testThemeCookie,
    }),
  )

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
 * Worth the extra request: it is the only place that proves `/settings/account` renders
 * a token the action will accept. A switch drawn outside its form, or a page that lost
 * `<CsrfField />`, looks perfectly fine until the first click.
 */
async function signedIn(router: Awaited<ReturnType<typeof testRouter>>) {
  let { cookie } = await browserWithSession(router)

  let page = await router.fetch(
    new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
  )
  assert.equal(page.status, 200)

  let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(await page.text())
  assert.ok(token, 'the account page rendered no CSRF token')

  return { cookie, token: token[1]! }
}

async function post(
  router: Awaited<ReturnType<typeof testRouter>>,
  {
    accept,
    cookie,
    preference = 'theme',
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

describe('choosing a theme', () => {
  it('sends a submitted form somewhere to land', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let response = await post(router, { cookie, token, value: 'dark' })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.settings.account.href())
    assert.match(response.headers.get('Set-Cookie') ?? '', /^fakturace_theme=/)
  })

  it('answers the island with nothing at all', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let response = await post(router, {
      accept: 'application/json',
      cookie,
      token,
      value: 'dark',
    })

    assert.equal(response.status, 204)
    assert.equal(response.headers.get('Location'), null)
    assert.match(response.headers.get('Set-Cookie') ?? '', /^fakturace_theme=/)
  })

  /*
   * The third choice is the absence of a cookie, so this answer has to expire one —
   * whichever shape it comes in. A 204 that forgot the header would leave the island
   * showing "podle systému" over a page still pinned to the old colour.
   */
  it('forgets the choice in both shapes', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    for (let accept of [undefined, 'application/json']) {
      let response = await post(router, { accept, cookie, token, value: 'system' })

      assert.match(response.headers.get('Set-Cookie') ?? '', /Max-Age=0/)
    }
  })

  /*
   * The failure the island could not otherwise see, and the one that shipped for an hour.
   * A session with nobody in it still carries a CSRF token, so the POST gets past
   * `csrf()` and is turned away by `requireEditor()` — with a **303**, the same status
   * the success path used to answer with. Asking for a 204 is what makes these two
   * distinguishable to a `fetch`, and refusing to follow the redirect is what keeps the
   * sign-in page it points at from reporting `ok` on its behalf.
   */
  it('turns a session with no editor away with a redirect, never a 204', async () => {
    let router = await testRouter()
    let { cookie, token } = await browserWithSession(router, false)

    let response = await post(router, { accept: 'application/json', cookie, token, value: 'dark' })

    assert.equal(response.status, 303)
    assert.match(response.headers.get('Location') ?? '', /^\/sign-in\//)
    /* The session cookie rides along on every response; the theme's must not. */
    assert.doesNotMatch(response.headers.get('Set-Cookie') ?? '', /fakturace_theme/)
  })

  /* And with no session at all it never even gets that far — `csrf()` is two layers up. */
  it('refuses a post carrying no session', async () => {
    let response = await post(await testRouter(), {
      accept: 'application/json',
      cookie: '',
      token: 'whatever',
      value: 'dark',
    })

    assert.equal(response.status, 403)
    assert.doesNotMatch(response.headers.get('Set-Cookie') ?? '', /fakturace_theme/)
  })
})

describe('choosing Vystavil or Vystavila', () => {
  /*
   * The third store this one address writes to, and the first that belongs to a person: the
   * theme is a cookie, QR platba is a column on the association's row, and this is a column
   * on the person who is signed in.
   */
  it('stores the choice on the person and sends a submitted form back to Váš účet', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let response = await post(router, {
      cookie,
      preference: 'issuer-label',
      token,
      value: 'Vystavila',
    })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.settings.account.href())

    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    assert.match(await page.text(), /aria-pressed="true"[^>]*name="value"[^>]*value="Vystavila"/)
  })

  /* Read back rather than trusted, like every other stored choice in this app: a submission
     carrying a third word leaves the person issuing under the one it issued under before. */
  it('keeps the plain form when the word is one it does not know', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    await post(router, { cookie, preference: 'issuer-label', token, value: 'Vystavilo' })

    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    assert.match(await page.text(), /aria-pressed="true"[^>]*name="value"[^>]*value="Vystavil"/)
  })
})

describe('choosing QR platba', () => {
  /*
   * The same route and the same two answers as the theme, and a different store: this one
   * is a column on the settings row, because a QR code is printed on a document and "which
   * person asked for it" is not something an invoice could honour.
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
   * The keys every object literal carries whether or not anybody put them there. A plain
   * `PREFERENCES[key]` hands `toString` and friends back as truthy, which walks straight
   * past the whitelist, writes, and then redirects to an address that does not exist — a
   * 500 on a request that has already changed something. A word nobody would think to try
   * is exactly why this is asserted rather than assumed.
   */
  it('refuses the keys it inherits from Object.prototype', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    for (let preference of ['toString', 'constructor', 'valueOf', 'hasOwnProperty']) {
      let response = await post(router, { cookie, preference, token, value: 'no' })
      assert.equal(response.status, 400, preference)
    }

    /* Nothing was written on the way to being refused. */
    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.invoicing.href()}`, { headers: { cookie } }),
    )
    assert.match(await page.text(), /aria-pressed="true"[^>]*name="value"[^>]*value="yes"/)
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

  /*
   * *Váš účet* is the section whose act is not a save, and it asks for the same thing: it
   * answers `/settings/account` with a `303`, so the reader is left standing beside the signature
   * they just replaced. *Odhlásit* is the one form on that screen that
   * leaves, and it is checked here for asking nothing.
   */
  it('keeps the reader in place on Váš účet, except where the act signs them out', async () => {
    let router = await testRouter()
    let { cookie } = await signedIn(router)

    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    let html = await page.text()
    let formPostingTo = (action: string) =>
      new RegExp(`<form[^>]*action="${action}"[^>]*>`).exec(html)?.[0]

    let signature = formPostingTo(routes.settings.signature.href())

    assert.ok(signature, 'Váš účet drew no form for the signature')
    assert.match(signature, /data-rmx-reset-scroll="false"/)

    let signOut = formPostingTo(routes.auth.signOut.href())

    assert.ok(signOut, 'Váš účet drew no sign-out form')
    assert.ok(
      !signOut.includes('data-rmx-reset-scroll'),
      'the sign-in page would open partway down, where the account screen was left',
    )
  })
})

/*
 * Whose signature the screen shows, and whose it takes off. Both answers are the signed-in
 * person and neither is the settings row, which is the whole of the rule as a controller sees
 * it: two editors on one association must not be able to sign each other's documents.
 */
describe('the signature on Váš účet', () => {
  async function signedInWithSignature(router: Awaited<ReturnType<typeof testRouter>>) {
    let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}?signature`))
    let setCookie = seeded.headers.get('Set-Cookie')
    assert.ok(setCookie, 'the probe route stored no session')
    let cookie = setCookie.slice(0, setCookie.indexOf(';'))

    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    let html = await page.text()
    let token = /name="_csrf"[^>]*value="([^"]+)"/.exec(html)
    assert.ok(token, 'the account page rendered no CSRF token')

    return { cookie, html, token: token[1]! }
  }

  it('shows the signature stored for the person who is signed in', async () => {
    let { html } = await signedInWithSignature(await testRouter())

    assert.match(html, new RegExp(`src="/settings/signature/${signatureKey(PNG)}"`))
  })

  /* A person with nothing uploaded draws no image and no Odebrat — the area invites, and
     what it invites is a first upload rather than an exchange. */
  it('invites a first upload when the person has none', async () => {
    let router = await testRouter()
    let { cookie } = await signedIn(router)
    let html = await accountHtml(router, cookie)

    assert.match(html, /Přetáhněte sem PNG/)
    assert.doesNotMatch(html, />Odebrat</)
  })

  it('takes it off the person, and says it did', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedInWithSignature(router)

    let body = new FormData()
    body.set('_csrf', token)
    body.set('intent', 'remove')

    let response = await router.fetch(
      new Request(`http://localhost${routes.settings.signature.href()}`, {
        body,
        headers: { cookie },
        method: 'POST',
      }),
    )

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.settings.account.href())
    assert.match(await accountHtml(router, cookie), /Přetáhněte sem PNG/)
  })

  async function accountHtml(router: Awaited<ReturnType<typeof testRouter>>, cookie: string) {
    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    assert.equal(page.status, 200)

    return await page.text()
  }
})

/*
 * The route the `<img>` on every preview and on Váš účet points at.
 *
 * Worth its own case because nothing else could see it fail: a route that throws reaches the
 * page as a broken image and nothing else.
 */
describe('serving the signature bytes', () => {
  it('answers with the bytes that were stored', async () => {
    let router = await testRouter()
    let { cookie, token } = await signedIn(router)

    let body = new FormData()
    body.set('_csrf', token)
    body.set('signature', new File([PNG], 'podpis.png', { type: 'image/png' }))
    let saved = await router.fetch(
      new Request(`http://localhost${routes.settings.signature.href()}`, {
        body,
        headers: { cookie },
        method: 'POST',
      }),
    )
    assert.equal(saved.status, 303)

    let key = /\/settings\/signature\/([a-f0-9]+)"/.exec(await accountHtml(router, cookie))?.[1]
    assert.ok(key, 'the account page draws no signature to fetch')

    let image = await router.fetch(
      new Request(`http://localhost${routes.settings.signatureImage.href({ key })}`, {
        headers: { cookie },
      }),
    )

    assert.equal(image.status, 200)
    assert.equal(image.headers.get('Content-Type'), 'image/png')
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), PNG)
  })

  it('is a 404 for a key nothing was ever stored under', async () => {
    let router = await testRouter()
    let { cookie } = await signedIn(router)

    let image = await router.fetch(
      new Request(
        `http://localhost${routes.settings.signatureImage.href({ key: 'a'.repeat(64) })}`,
        {
          headers: { cookie },
        },
      ),
    )

    assert.equal(image.status, 404)
  })

  async function accountHtml(router: Awaited<ReturnType<typeof testRouter>>, cookie: string) {
    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    assert.equal(page.status, 200)

    return await page.text()
  }
})
