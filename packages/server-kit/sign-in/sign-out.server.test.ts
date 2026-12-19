import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { Session } from 'remix/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import {
  choosesAccount,
  createChooseAccountCookie,
  createSessionCookie,
  createSignedInUntilCookie,
} from './cookies.ts'
import { signOut } from './sign-out.server.ts'

const ENVIRONMENT = { NODE_ENV: 'test', SESSION_SECRET: 'test-secret' }
const COOKIES = { lifetime: Temporal.Duration.from({ hours: 7 * 24 }), prefix: 'app' }

describe('signOut', () => {
  it('forgets the identity, rotates the id, flashes when, forgets the marker and makes the next sign-in a chosen one', async () => {
    let chooseAccount = createChooseAccountCookie(ENVIRONMENT, COOKIES)
    let router = createRouter({
      middleware: [
        session(createSessionCookie(ENVIRONMENT, COOKIES), createMemorySessionStorage()),
      ],
    })
    router.get('/in', (context) => {
      let current = context.get(Session)
      current.set('person', { email: 'eva.mala@vednemesicnik.test' })
      current.set('organiser', true)
      current.set('_csrf', 'kept')
      return Response.json({ id: current.id })
    })
    router.post('/out', (context) =>
      signOut(context, {
        chooseAccount,
        identityKeys: ['person', 'organiser'],
        now: () => Temporal.Instant.from('2026-12-17T08:00:00Z'),
        signInPath: '/sign-in',
        signedInUntil: createSignedInUntilCookie(ENVIRONMENT, COOKIES),
        signedOutAtKey: 'signedOutAt',
      }),
    )
    router.get('/peek', (context) => {
      let current = context.get(Session)
      return Response.json({
        csrf: current.get('_csrf') ?? null,
        id: current.id,
        organiser: current.get('organiser') ?? null,
        person: current.get('person') ?? null,
        signedOutAt: current.get('signedOutAt') ?? null,
      })
    })
    let cookieOf = (response: Response) =>
      response.headers
        .getSetCookie()
        .find((line) => line.startsWith('app_session='))
        ?.split(';')[0] ?? ''

    let signedIn = await router.fetch('http://localhost/in')
    let { id } = (await signedIn.json()) as { id: string }

    let out = await router.fetch('http://localhost/out', {
      headers: { Cookie: cookieOf(signedIn) },
      method: 'POST',
    })
    assert.equal(out.status, 303)
    assert.equal(out.headers.get('Location'), '/sign-in?signed-out=1')
    assert.ok(
      out.headers
        .getSetCookie()
        .some((line) => line.startsWith('app_signed_in_until=;') && line.includes('Max-Age=0')),
    )
    let chosen = out.headers.getSetCookie().find((line) => line.startsWith('app_choose_account='))
    assert.ok(chosen?.includes(`Max-Age=${7 * 24 * 60 * 60}`))
    let next = new Request('http://localhost/', {
      headers: { Cookie: chosen?.split(';')[0] ?? '' },
    })
    assert.equal(await choosesAccount(chooseAccount, next), true)

    let after = await router.fetch('http://localhost/peek', { headers: { Cookie: cookieOf(out) } })
    let read = (await after.json()) as Record<string, unknown>
    assert.notEqual(read.id, id)
    assert.deepEqual(
      { ...read, id: null },
      {
        csrf: 'kept',
        id: null,
        organiser: null,
        person: null,
        signedOutAt: '2026-12-17T08:00:00.000Z',
      },
    )
  })
})
