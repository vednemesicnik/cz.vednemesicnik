import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'remix/test'
import { createFsFileStorage } from 'remix/file-storage/fs'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf, getCsrfToken } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
import { logger } from 'remix/middleware/logger'
import { createRouter } from 'remix/router'

import {
  AUTHORIZATION_TTL_MS,
  DEVICE_SESSION_KEY,
  EDITOR_SESSION_KEY,
} from '../../auth/session.server.ts'
import type { StoredDevice, StoredEditor } from '../../auth/session.server.ts'
import {
  createSqliteInvoiceRepository,
  openInvoiceDatabase,
} from '../../data/sqlite-invoice-repository.server.ts'
import type { SignatureStore } from '../../data/signature-storage.server.ts'
import { createSqliteSessionStorage } from '../../data/sqlite-session-storage.server.ts'
import { now } from '../../domain/dates.ts'
import type { InvoicePdf } from '../../gas/invoice-pdf.server.ts'
import type { MailSend } from '../../gas/mail-send.server.ts'
import { loadAuth } from '../../middleware/auth.server.ts'
import { loadDocuments } from '../../middleware/documents.server.ts'
import { loadMail } from '../../middleware/mail.server.ts'
import { catchProblems } from '../../middleware/problems.server.tsx'
import { takeToasts } from '../../middleware/toasts.server.ts'
import { render } from '../../middleware/render.tsx'
import { loadRepository, Repository } from '../../middleware/repository.server.ts'
import { loadSignIns } from '../../middleware/sessions.server.ts'
import { loadSignatureFiles } from '../../middleware/signature-files.server.ts'
import { loadTheme } from '../../middleware/theme.server.ts'
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import controller from './controller.tsx'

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
 * session store and writing the shape `loadAuth` reads, which would pass just as happily if
 * that shape changed.
 */

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

/**
 * The real file store, in a directory that goes away with the process.
 *
 * A `Map` of `File`s would be simpler and would prove nothing: the store hands back a
 * `LazyFile`, and the bug this guards against is that `Response` accepts an ordinary `File`
 * and refuses that one. A stand-in that is not the same kind of thing tests the stand-in.
 */
function temporaryFiles(): SignatureStore {
  let directory = mkdtempSync(join(tmpdir(), 'signature-route-'))
  after(() => rmSync(directory, { force: true, recursive: true }))

  return createFsFileStorage(directory) as SignatureStore
}

function testRouter() {
  /*
   * A real database, and the real session store on top of it, rather than the memory store
   * the other harnesses use. Sessions are rows here: `sessions.account_id` is a foreign key
   * into `accounts`, and the account is written by the probe below exactly as the Google
   * callback writes it — which is what makes the sign-in list something these tests can
   * assert on rather than a fixture.
   */
  let database = openInvoiceDatabase(':memory:')
  let sessions = createSqliteSessionStorage(database)

  let router = createRouter<AppContext>({
    middleware: [
      logger(),
      render(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), sessions),
      loadSignIns(sessions),
      asyncContext(),
      csrf(),
      /*
       * Never consulted: the stored decision below has not expired, so `loadAuth`
       * returns the editor without re-checking. Injected anyway, so that a change which
       * did make it ask cannot reach the Directory API from a test.
       */
      loadAuth(async () => ({ allowed: true, editor: EDITOR })),
      loadRepository(createSqliteInvoiceRepository(database)),
      /* Never read here — the settings controller touches neither. They are in the stack
         because `AppContext` is what the controller is typed against, and a stack missing
         an entry cannot be handed one. */
      loadDocuments({} as InvoicePdf),
      loadMail({} as MailSend),
      /* A store in memory, so the routes that read and write bytes can be driven without
         writing into the app's own `db/blobs`. */
      loadSignatureFiles(temporaryFiles()),
      catchProblems(),
      takeToasts(),
      loadTheme(),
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
      // The account first, as the callback does it: the session row points at it.
      let account = await context
        .get(Repository)
        .upsertGoogleAccount(
          { displayName: EDITOR.displayName, email: EDITOR.email, providerId: 'google-marek' },
          now(),
        )

      /* A signature already on the row, for the cases about reading and removing one. The
         upload path is not driven from here: it writes real bytes into `db/blobs/`. */
      let key = context.url.searchParams.get('signature')
      if (key !== null) {
        await context
          .get(Repository)
          .saveAccountSignature(account.id, { fileName: 'podpis.png', key })
      }

      context.get(Session)?.set(EDITOR_SESSION_KEY, {
        authorizedUntil: Date.now() + AUTHORIZATION_TTL_MS,
        displayName: account.displayName,
        email: account.email,
        id: account.id,
      } satisfies StoredEditor)

      // As the callback does it too, so that the list has a device to name.
      context.get(Session)?.set(DEVICE_SESSION_KEY, {
        ip: null,
        userAgent: context.request.headers.get('User-Agent'),
      } satisfies StoredDevice)
    }

    return new Response(getCsrfToken(context), { status: 200 })
  })

  router.map(routes.settings, controller)

  return router
}

/** The `Cookie` header of a browser with a session, signed in unless asked otherwise. */
async function browserWithSession(
  router: ReturnType<typeof testRouter>,
  editor = true,
  userAgent?: string,
) {
  let seeded = await router.fetch(
    new Request(`http://localhost${SIGN_IN_PROBE}${editor ? '' : '?editor=no'}`, {
      headers: userAgent === undefined ? {} : { 'User-Agent': userAgent },
    }),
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
async function signedIn(router: ReturnType<typeof testRouter>) {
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
  router: ReturnType<typeof testRouter>,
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
    let router = testRouter()
    let { cookie, token } = await signedIn(router)

    let response = await post(router, { cookie, token, value: 'dark' })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.settings.account.href())
    assert.match(response.headers.get('Set-Cookie') ?? '', /^billing_theme=/)
  })

  it('answers the island with nothing at all', async () => {
    let router = testRouter()
    let { cookie, token } = await signedIn(router)

    let response = await post(router, {
      accept: 'application/json',
      cookie,
      token,
      value: 'dark',
    })

    assert.equal(response.status, 204)
    assert.equal(response.headers.get('Location'), null)
    assert.match(response.headers.get('Set-Cookie') ?? '', /^billing_theme=/)
  })

  /*
   * The third choice is the absence of a cookie, so this answer has to expire one —
   * whichever shape it comes in. A 204 that forgot the header would leave the island
   * showing "podle systému" over a page still pinned to the old colour.
   */
  it('forgets the choice in both shapes', async () => {
    let router = testRouter()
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
    let router = testRouter()
    let { cookie, token } = await browserWithSession(router, false)

    let response = await post(router, { accept: 'application/json', cookie, token, value: 'dark' })

    assert.equal(response.status, 303)
    assert.match(response.headers.get('Location') ?? '', /^\/sign-in\?/)
    /* The session cookie rides along on every response; the theme's must not. */
    assert.doesNotMatch(response.headers.get('Set-Cookie') ?? '', /billing_theme/)
  })

  /* And with no session at all it never even gets that far — `csrf()` is two layers up. */
  it('refuses a post carrying no session', async () => {
    let response = await post(testRouter(), {
      accept: 'application/json',
      cookie: '',
      token: 'whatever',
      value: 'dark',
    })

    assert.equal(response.status, 403)
    assert.doesNotMatch(response.headers.get('Set-Cookie') ?? '', /billing_theme/)
  })
})

describe('choosing Vystavil or Vystavila', () => {
  /*
   * The third store this one address writes to, and the first that belongs to a person: the
   * theme is a cookie, QR platba is a column on the association's row, and this is a column
   * on the account of whoever is signed in.
   */
  it('stores the choice on the account and sends a submitted form back to Váš účet', async () => {
    let router = testRouter()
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
     carrying a third word leaves the account issuing under the one it issued under before. */
  it('keeps the plain form when the word is one it does not know', async () => {
    let router = testRouter()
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
    let router = testRouter()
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
    let router = testRouter()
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
    let router = testRouter()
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
    let router = testRouter()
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
    router: ReturnType<typeof testRouter>,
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
    let router = testRouter()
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
    let router = testRouter()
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
    let router = testRouter()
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
   * *Váš účet* is the section whose acts are not a save, and they ask for the same thing: both
   * answer `/settings/account` with a `303`, so the reader is left standing among the sign-ins
   * or beside the signature they just replaced. *Odhlásit* is the one form on that screen that
   * leaves, and it is checked here for asking nothing.
   */
  it('keeps the reader in place on Váš účet, except where the act signs them out', async () => {
    let router = testRouter()
    let { cookie } = await signedIn(router)
    /* A second browser, because *Ukončit* is drawn per foreign sign-in: with only this one the
       screen says *toto zařízení* and the form under test does not exist. */
    await browserWithSession(router, true)

    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    let html = await page.text()
    let formPostingTo = (action: string) =>
      new RegExp(`<form[^>]*action="${action}"[^>]*>`).exec(html)?.[0]

    for (let action of [routes.settings.revokeSession.href(), routes.settings.signature.href()]) {
      let form = formPostingTo(action)

      assert.ok(form, `Váš účet drew no form posting to ${action}`)
      assert.match(form, /data-rmx-reset-scroll="false"/, action)
    }

    let signOut = formPostingTo(routes.auth.signOut.href())

    assert.ok(signOut, 'Váš účet drew no sign-out form')
    assert.ok(
      !signOut.includes('data-rmx-reset-scroll'),
      'the sign-in page would open partway down, where the account screen was left',
    )
  })
})

/*
 * The block `9i` draws, driven through the real store: a sign-in is a row, so a second
 * browser is a second row, and *Ukončit* is a DELETE that the other browser finds out about
 * on its next request.
 */
describe('ending a sign-in', () => {
  let EDGE_WINDOWS =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0'

  async function accountHtml(router: ReturnType<typeof testRouter>, cookie: string) {
    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    assert.equal(page.status, 200)

    return await page.text()
  }

  /** The ids the screen offers to end — every row but the one being read from. */
  function endableIds(html: string): string[] {
    return [...html.matchAll(/name="session"[^>]*value="([^"]+)"/g)].map((match) => match[1]!)
  }

  async function endSignIn(
    router: ReturnType<typeof testRouter>,
    { cookie, id, token }: { cookie: string; id: string; token: string },
  ) {
    let body = new FormData()
    body.set('_csrf', token)
    body.set('session', id)

    return await router.fetch(
      new Request(`http://localhost${routes.settings.revokeSession.href()}`, {
        body,
        headers: { cookie },
        method: 'POST',
      }),
    )
  }

  it('marks the row it is being read from and offers it no way out', async () => {
    let router = testRouter()
    let { cookie } = await signedIn(router)

    let html = await accountHtml(router, cookie)

    assert.match(html, />Přihlášení</)
    assert.match(html, />toto zařízení</)
    // The one row there is, and it is mine — `Odhlásit` above is the way out of it.
    assert.deepEqual(endableIds(html), [])
  })

  it('names the other browser and ends it', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    await browserWithSession(router, true, EDGE_WINDOWS)

    let listed = endableIds(await accountHtml(router, mine.cookie))
    assert.equal(listed.length, 1)

    let response = await endSignIn(router, {
      cookie: mine.cookie,
      id: listed[0]!,
      token: mine.token,
    })

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.settings.account.href())

    let after = await accountHtml(router, mine.cookie)
    assert.deepEqual(endableIds(after), [])
    assert.match(after, /Přihlášení na Edge · Windows ukončeno/)
  })

  it('sends the browser it ended back to the sign-in page', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    let other = await browserWithSession(router)

    let [id] = endableIds(await accountHtml(router, mine.cookie))
    await endSignIn(router, { cookie: mine.cookie, id: id!, token: mine.token })

    let refused = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, {
        headers: { cookie: other.cookie },
      }),
    )

    assert.equal(refused.status, 303)
    assert.match(refused.headers.get('Location') ?? '', /^\/sign-in\?/)
  })

  /* Scoped in the store, so an id belonging to somebody else is simply not in the answer —
     and a stale button press lands on the screen rather than on an error. */
  it('does nothing for an id it was not offered', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    await browserWithSession(router)

    let before = endableIds(await accountHtml(router, mine.cookie))
    let response = await endSignIn(router, {
      cookie: mine.cookie,
      id: 'nothing-of-mine',
      token: mine.token,
    })

    assert.equal(response.status, 303)
    assert.deepEqual(endableIds(await accountHtml(router, mine.cookie)), before)
  })
})

describe('ending every other sign-in', () => {
  async function accountHtml(router: ReturnType<typeof testRouter>, cookie: string) {
    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )

    return await page.text()
  }

  function endableIds(html: string): string[] {
    return [...html.matchAll(/name="session"[^>]*value="([^"]+)"/g)].map((match) => match[1]!)
  }

  async function endOthers(
    router: ReturnType<typeof testRouter>,
    { cookie, token }: { cookie: string; token: string },
  ) {
    let body = new FormData()
    body.set('_csrf', token)

    return await router.fetch(
      new Request(`http://localhost${routes.settings.revokeOtherSessions.href()}`, {
        body,
        headers: { cookie },
        method: 'POST',
      }),
    )
  }

  it('is not offered while one word in one row would do the same', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    await browserWithSession(router)

    let html = await accountHtml(router, mine.cookie)

    assert.equal(endableIds(html).length, 1)
    assert.equal(html.includes('Ukončit ostatní přihlášení'), false)
  })

  it('appears from two upwards, and the question counts them', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    await browserWithSession(router)
    await browserWithSession(router)

    let html = await accountHtml(router, mine.cookie)
    assert.match(html, />Ukončit ostatní přihlášení</)

    let question = await router.fetch(
      new Request(`http://localhost${routes.settings.askRevokeOtherSessions.href()}`, {
        headers: { cookie: mine.cookie },
      }),
    )

    assert.match(await question.text(), /Ukončit 2 další přihlášení\?/)
  })

  it('keeps this one and ends the rest, without a word about it', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    await browserWithSession(router)
    await browserWithSession(router)

    let response = await endOthers(router, mine)
    assert.equal(response.status, 303)

    let after = await accountHtml(router, mine.cookie)
    assert.deepEqual(endableIds(after), [])
    assert.match(after, />toto zařízení</)
    // `9g`: the dialog already said the count, and the list says the rest.
    assert.equal(after.includes('ukončeno'), false)
  })

  /*
   * The same question at the act's own address, which is where a browser running no script
   * reaches it — `10a` (90 Adresy a routování), *„táž cesta odpověď přijme (`POST`) i otázku
   * vykreslí (`GET`)."* On a page it is the content and not the card: nothing floats over a
   * screen, because the address is the question.
   */
  it('asks the same question as a page, posting back to that same path', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    await browserWithSession(router)
    await browserWithSession(router)

    let response = await router.fetch(
      new Request(`http://localhost${routes.settings.askRevokeOtherSessions.href()}`, {
        headers: { cookie: mine.cookie },
      }),
    )
    let html = await response.text()

    assert.equal(response.status, 200)
    assert.match(html, /Ukončit 2 další přihlášení\?/)
    assert.ok(
      html.includes(`<form action="${routes.settings.revokeOtherSessions.href()}"`),
      'the answer posts somewhere other than the address it was asked at',
    )
    assert.ok(!html.includes('role="dialog"'), 'the page drew the card instead of its content')
  })

  /* Below two there is no question, so its address stands for nothing — the same condition
     the link is drawn under, answered here rather than merely left undrawn. */
  it('has no question to draw while one word in one row would do the same', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    await browserWithSession(router)

    let response = await router.fetch(
      new Request(`http://localhost${routes.settings.askRevokeOtherSessions.href()}`, {
        headers: { cookie: mine.cookie },
      }),
    )

    assert.equal(response.status, 404)
  })

  /* The address can be kept and pressed later; the drawing is not the rule. */
  it('refuses below two, however it is reached', async () => {
    let router = testRouter()
    let mine = await signedIn(router)
    let other = await browserWithSession(router)

    let response = await endOthers(router, mine)
    assert.equal(response.status, 303)

    let still = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, {
        headers: { cookie: other.cookie },
      }),
    )
    assert.equal(still.status, 200)
  })
})

/*
 * Whose signature the screen shows, and whose it takes off. Both answers are the signed-in
 * account and neither is the settings row, which is the whole of the rule as a controller sees
 * it: two editors on one association must not be able to sign each other's documents.
 */
describe('the signature on Váš účet', () => {
  const KEY = 'a'.repeat(64)

  async function signedInWithSignature(router: ReturnType<typeof testRouter>) {
    let seeded = await router.fetch(
      new Request(`http://localhost${SIGN_IN_PROBE}?signature=${KEY}`),
    )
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

  it('shows the signature stored on the account that is signed in', async () => {
    let { html } = await signedInWithSignature(testRouter())

    assert.match(html, new RegExp(`src="/settings/signature/${KEY}"`))
  })

  /* An account with nothing uploaded draws no image and no Odebrat — the area invites, and
     what it invites is a first upload rather than an exchange. */
  it('invites a first upload when the account has none', async () => {
    let router = testRouter()
    let { cookie } = await signedIn(router)
    let html = await accountHtml(router, cookie)

    assert.match(html, /Přetáhněte sem PNG/)
    assert.doesNotMatch(html, />Odebrat</)
  })

  it('takes it off the account, and says it did', async () => {
    let router = testRouter()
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

  async function accountHtml(router: ReturnType<typeof testRouter>, cookie: string) {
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
 * Worth its own case because nothing else could see it fail: what the store hands back is a
 * `LazyFile`, `Response` does not take one as a body, and the throw that follows reaches the
 * page as a broken image and nothing else. The signature was unservable for as long as it
 * existed, and the only reason nobody noticed is that nobody had uploaded one.
 */
describe('serving the signature bytes', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02])

  it('answers with the bytes that were stored', async () => {
    let router = testRouter()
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
    let router = testRouter()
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

  async function accountHtml(router: ReturnType<typeof testRouter>, cookie: string) {
    let page = await router.fetch(
      new Request(`http://localhost${routes.settings.account.href()}`, { headers: { cookie } }),
    )
    assert.equal(page.status, 200)

    return await page.text()
  }
})
