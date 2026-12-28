import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { session } from 'remix/middleware/session'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { AUTHORIZATION_TTL_MS, EDITOR_SESSION_KEY } from '../../auth/session.server.ts'
import type { StoredEditor } from '../../auth/session.server.ts'
import type { RegistryLookup } from '../../domain/public/registry.ts'
import { normalizeIco } from '../../domain/public/registry.ts'
import { loadAuth } from '../../middleware/auth.server.ts'
import { loadRegistry } from '../../middleware/registry.server.ts'
import type { Registry } from '../../registry/registry.server.ts'
import { routes } from '../../routes.ts'
import type { AppContext } from '../../router.ts'
import controller from './controller.ts'

const EDITOR = { displayName: 'Marek Vzorový', email: 'marek@vednemesicnik.test' }

const SIGN_IN_PROBE = '/__seed-session'

function setUp(options: { isSignedIn: boolean }) {
  let asked: string[] = []
  let answers: Record<string, RegistryLookup> = {
    '10101013': {
      party: {
        city: 'Příkladov',
        name: 'Město Příklad',
        street: 'Příkladná 1',
        taxNumber: 'CZ10101013',
        zip: '999 01',
      },
      status: 'found',
    },
    '30303030': { status: 'unreachable' },
  }
  let registry: Registry = {
    async lookup(ico) {
      asked.push(ico)
      return answers[normalizeIco(ico)] ?? { status: 'not-found' }
    },
  }

  let router = createRouter<AppContext>({
    middleware: [
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      loadAuth(async () => ({ allowed: true, editor: EDITOR })),
      loadRegistry(registry),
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
  router.map(routes.registry, controller)

  async function browserCookie(): Promise<string> {
    if (!options.isSignedIn) return ''

    let seeded = await router.fetch(new Request(`http://localhost${SIGN_IN_PROBE}`))
    let setCookie = seeded.headers.get('Set-Cookie')
    assert.ok(setCookie, 'the probe route stored no session')
    return setCookie.slice(0, setCookie.indexOf(';'))
  }

  async function lookup(ico: string) {
    let query = new URLSearchParams({ ico })
    let response = await router.fetch(
      new Request(`http://localhost${routes.registry.lookup.href()}?${query}`, {
        headers: { cookie: await browserCookie() },
      }),
    )

    return { body: response.ok ? await response.json() : null, response }
  }

  return { asked, lookup }
}

describe('the register lookup', () => {
  it('answers with what the register said, one question per request', async () => {
    let { asked, lookup } = setUp({ isSignedIn: true })

    let found = await lookup('1010 1013')
    let unreachable = await lookup('30303030')
    let notFound = await lookup('20202020')

    assert.equal(found.body.status, 'found')
    assert.equal(found.body.party.name, 'Město Příklad')
    assert.equal(found.response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(unreachable.body, { status: 'unreachable' })
    assert.deepEqual(notFound.body, { status: 'not-found' })
    assert.deepEqual(asked, ['1010 1013', '30303030', '20202020'])
  })

  it('refuses an IČO that cannot be one without asking the register', async () => {
    let { asked, lookup } = setUp({ isSignedIn: true })

    assert.equal((await lookup('1234')).response.status, 400)
    assert.equal((await lookup('')).response.status, 400)
    assert.deepEqual(asked, [])
  })

  it('sends nobody signed out anywhere near the register', async () => {
    let { asked, lookup } = setUp({ isSignedIn: false })

    let { response } = await lookup('10101013')

    assert.equal(response.status, 303)
    assert.deepEqual(asked, [])
  })
})
