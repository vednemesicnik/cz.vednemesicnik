import { createRouter } from 'remix/router'
import { get, post, route } from 'remix/routes'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { stamp } from '../stamp.ts'
import { createSignedInUntilCookie } from './cookies.ts'
import { appPages } from './form-page.ts'
import { createSignInRedirect } from './sign-in-redirect.server.ts'

const ENVIRONMENT = { NODE_ENV: 'test', SESSION_SECRET: 'test-secret' }
const NOW = Temporal.Instant.from('2026-12-17T08:00:00Z')
const ORIGIN = 'http://localhost'

const routes = route({
  admin: {
    index: get('/admin'),
    settings: get('/admin/settings'),
    saveSettings: post('/admin/settings/save'),
  },
  home: get('/'),
})

const signedInUntil = createSignedInUntilCookie(ENVIRONMENT, {
  lifetime: Temporal.Duration.from({ hours: 24 }),
  prefix: 'app',
})

/** A router whose every request is refused, as a page behind a sign-in refuses one without it. */
function refusingRouter(returnTo?: string) {
  let refusal = createSignInRedirect({
    fallbackPath: '/admin',
    googleStartPath: '/admin/sign-in/google',
    now: () => NOW,
    pages: appPages(routes),
    signInPath: '/admin/sign-in',
    under: '/admin',
  })
  let router = createRouter({
    middleware: [
      refusal.withSignInSetup({ origin: ORIGIN, signedInUntil }, (_context, next) => next()),
    ],
  })
  router.get('/admin/settings', (context) => refusal.signInRedirect(context, returnTo))
  router.post('/admin/settings/save', (context) => refusal.signInRedirect(context, returnTo))
  router.get('/expired', async (context) => Response.json(await refusal.hasSignInExpired(context)))
  return router
}

async function marker(until: Temporal.Instant): Promise<string> {
  return (await signedInUntil.serialize(stamp(until))).split(';')[0] ?? ''
}

/** Where a silent sign-in starts, coming back to `redirectTo`. */
const SILENT = '/admin/sign-in/google?silent=1&redirectTo='

describe('the refusal of a request without a sign-in', () => {
  it('signs in silently, coming back to the page asked for', async () => {
    let refused = await refusingRouter().fetch(`${ORIGIN}/admin/settings?tab=access`)
    assert.equal(refused.status, 303)
    assert.equal(refused.headers.get('Location'), `${SILENT}%2Fadmin%2Fsettings%3Ftab%3Daccess`)
    assert.deepEqual(refused.headers.getSetCookie(), [])
  })

  it('comes back to the page a refused form was on, or to the fallback', async () => {
    let fromPage = await refusingRouter().fetch(`${ORIGIN}/admin/settings/save`, {
      headers: { Referer: `${ORIGIN}/admin/settings/save?x=1` },
      method: 'POST',
    })
    assert.equal(fromPage.headers.get('Location'), `${SILENT}%2Fadmin%2Fsettings`)

    let fromElsewhere = await refusingRouter().fetch(`${ORIGIN}/admin/settings/save`, {
      headers: { Referer: 'https://external.test/admin/settings' },
      method: 'POST',
    })
    assert.equal(fromElsewhere.headers.get('Location'), `${SILENT}%2Fadmin`)
  })

  it('comes back where the app says instead of the request’s own path', async () => {
    let refused = await refusingRouter('/admin').fetch(`${ORIGIN}/admin/settings?token=secret`)
    assert.equal(refused.headers.get('Location'), `${SILENT}%2Fadmin`)
  })

  it('says once that the sign-in ran out, rather than renewing it, and forgets the marker', async () => {
    let headers = { Cookie: await marker(NOW.subtract({ hours: 1 })) }
    let router = refusingRouter()

    assert.equal(await (await router.fetch(`${ORIGIN}/expired`, { headers })).json(), true)
    let refused = await router.fetch(`${ORIGIN}/admin/settings`, { headers })
    assert.equal(
      refused.headers.get('Location'),
      '/admin/sign-in?redirectTo=%2Fadmin%2Fsettings&error=expired',
    )
    assert.ok(refused.headers.getSetCookie().some((line) => line.includes('Max-Age=0')))
  })

  it('signs in silently after a sign-in that ended early, and forgets the marker too', async () => {
    let headers = { Cookie: await marker(NOW.add({ hours: 1 })) }
    let router = refusingRouter()

    assert.equal(await (await router.fetch(`${ORIGIN}/expired`, { headers })).json(), false)
    let refused = await router.fetch(`${ORIGIN}/admin/settings`, { headers })
    assert.equal(refused.headers.get('Location'), `${SILENT}%2Fadmin%2Fsettings`)
    assert.ok(refused.headers.getSetCookie().some((line) => line.includes('Max-Age=0')))
  })
})
