import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createCookie } from 'remix/cookie'
import type { Database } from 'remix/data-table'
import { session } from 'remix/middleware/session'
import { createRouter } from 'remix/router'
import { createSession, Session } from 'remix/session'
import { describe, it } from 'remix/test'

import {
  DEVICE_SESSION_KEY,
  EDITOR_SESSION_KEY,
  SESSION_LIFETIME_HOURS,
} from '../auth/session.server.ts'
import { sessions } from './schema.generated.ts'
import { createSqliteSessionStorage, sweepExpiredSessions } from './session-storage.server.ts'
import { openTestDatabase } from './test-repository.server.ts'

const MAREK = 'marek@vednemesicnik.test'
const LUCIE = 'lucie@vednemesicnik.test'
const MORNING = Temporal.Instant.from('2026-08-03T06:00:00Z')

/** A store whose clock the test moves. */
async function fresh() {
  let database = await openTestDatabase(null)
  let clock = { now: MORNING }
  return { clock, database, store: createSqliteSessionStorage(database, () => clock.now) }
}

function countRows(database: Database): Promise<number> {
  return database.count(sessions)
}

describe('the SQLite session store', () => {
  it('writes nothing for a session nobody touched', async () => {
    let { database, store } = await fresh()

    assert.equal(await store.save(createSession()), null)
    assert.equal(await countRows(database), 0)
  })

  it('stores the bag and reads it back', async () => {
    let { store } = await fresh()
    let written = createSession()
    written.set('note', 'ahoj')

    let cookie = await store.save(written)
    assert.equal(cookie, written.id)

    let read = await store.read(cookie)
    assert.equal(read.id, written.id)
    assert.equal(read.get('note'), 'ahoj')
  })

  it('drops the row on destroy and clears the cookie', async () => {
    let { database, store } = await fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)

    written.destroy()

    assert.equal(await store.save(written), '')
    assert.equal(await countRows(database), 0)
  })

  /* Sign-in and sign-out both rotate. The row under the old id has to go, or a session
     fixed before either would still be a session. */
  it('deletes the row the id was rotated away from', async () => {
    let { database, store } = await fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)

    let old = written.id
    written.regenerateId(true)
    await store.save(written)

    assert.equal(await countRows(database), 1)
    assert.equal((await store.read(old)).id === old, false)
    assert.equal((await store.read(written.id)).get('note'), 'ahoj')
  })

  it('treats an expired row as no row at all', async () => {
    let { clock, store } = await fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)

    clock.now = MORNING.add({ hours: SESSION_LIFETIME_HOURS })

    let read = await store.read(written.id)
    assert.notEqual(read.id, written.id)
    assert.equal(read.get('note'), undefined)
  })

  /* A database put back from a backup brings the sessions of that day with it. */
  it('is swept of the expired rows when the app starts', async () => {
    let { database, store } = await fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)

    await sweepExpiredSessions(database, MORNING.add({ hours: SESSION_LIFETIME_HOURS - 1 }))
    assert.equal(await countRows(database), 1)

    await sweepExpiredSessions(database, MORNING.add({ hours: SESSION_LIFETIME_HOURS }))
    assert.equal(await countRows(database), 0)
  })

  /* Nobody is signed out over a half-written invoice: the hours run from the last request. */
  it('keeps a session in use past its first twelve hours', async () => {
    let { clock, store } = await fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)

    clock.now = MORNING.add({ hours: 11 })
    let used = await store.read(written.id)
    used.unset('toast')
    await store.save(used)

    clock.now = MORNING.add({ hours: 20 })
    assert.equal((await store.read(written.id)).get('note'), 'ahoj')
  })

  it('answers with a fresh session for a row nobody can parse', async () => {
    let { database, store } = await fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)
    await database.update(sessions, written.id, { data: '{' })

    assert.notEqual((await store.read(written.id)).id, written.id)
  })

  /* A `SessionStorage` is never handed the request, so the address comes out of the session. */
  it('files a session under the address of who is signed in', async () => {
    let { database, store } = await fresh()
    let written = createSession()
    written.set(EDITOR_SESSION_KEY, {
      authorizedUntil: Date.now(),
      displayName: 'Marek Vzorový',
      email: MAREK,
      id: 'a1',
    })
    await store.save(written)

    assert.equal((await database.find(sessions, written.id))?.email, MAREK)
  })

  it('leaves the address empty while nobody has signed in', async () => {
    let { database, store } = await fresh()
    let written = createSession()
    written.set('csrf', 'token')
    await store.save(written)

    let stored = await database.find(sessions, written.id)
    assert.ok(stored)
    assert.equal(stored.email, null)
  })
})

describe('listing and ending sign-ins', () => {
  async function signedIn(
    store: ReturnType<typeof createSqliteSessionStorage>,
    id: string,
    email: string,
  ) {
    let written = createSession()
    written.set(EDITOR_SESSION_KEY, {
      authorizedUntil: Date.now(),
      displayName: 'Kdokoli',
      email,
      id: 'a1',
    })
    written.set(DEVICE_SESSION_KEY, { ip: null, userAgent: id })
    await store.save(written)

    return written.id
  }

  it("lists only that person's own, most recent first", async () => {
    let { store } = await fresh()

    let mine = await signedIn(store, 'laptop', MAREK)
    await signedIn(store, 'phone', MAREK)
    await signedIn(store, 'hers', LUCIE)

    let listed = await store.listSignIns(MAREK)

    assert.equal(listed.length, 2)
    assert.ok(listed.some((signIn) => signIn.id === mine))
    assert.deepEqual([...listed].map((signIn) => signIn.userAgent).sort(), ['laptop', 'phone'])
  })

  it('refuses to end a row belonging to somebody else', async () => {
    let { store } = await fresh()

    let hers = await signedIn(store, 'hers', LUCIE)

    assert.equal(await store.endSignIn(MAREK, hers), false)
    assert.equal((await store.listSignIns(LUCIE)).length, 1)
  })

  /*
   * The one that makes ending a sign-in mean anything.
   *
   * Were a save an upsert, a request already in flight would write its row back after it had
   * been ended, and ending would work only against a browser that happened to be idle: the
   * opposite of the case it exists for, somebody else's computer in use.
   */
  it('does not write back a sign-in ended while a request was in flight', async () => {
    let { store } = await fresh()
    let id = await signedIn(store, 'laptop', MAREK)

    // The other browser starts a slow request and reads its session.
    let inflight = await store.read(id)

    assert.equal(await store.endSignIn(MAREK, id), true)

    // …and finishes. Every request dirties the session, so every request saves.
    inflight.unset('toast')

    assert.equal(await store.save(inflight), '', 'the browser is told its session is gone')
    assert.equal((await store.listSignIns(MAREK)).length, 0)
    assert.equal((await store.read(id)).get(EDITOR_SESSION_KEY), undefined)
  })

  it('ends every other row and keeps the one asking', async () => {
    let { store } = await fresh()

    let mine = await signedIn(store, 'laptop', MAREK)
    await signedIn(store, 'phone', MAREK)
    await signedIn(store, 'tablet', MAREK)

    assert.equal(await store.endOtherSignIns(MAREK, mine), 2)

    let left = await store.listSignIns(MAREK)
    assert.deepEqual(
      left.map((signIn) => signIn.id),
      [mine],
    )
  })
})

/* A page asks for several things at once, and each of them reads and saves the one session. */
describe('concurrent requests on one session', () => {
  it('answers fifteen parallel requests fifteen times 200', async () => {
    let { store } = await fresh()

    let router = createRouter({
      middleware: [session(createCookie('probe', { secrets: ['probe-secret'] }), store)],
    })

    router.get('/tick', (context) => {
      let current = context.get(Session)
      current?.set('ticks', String(Number(current.get('ticks') ?? 0) + 1))

      return new Response('ok', { status: 200 })
    })

    let opened = await router.fetch(new Request('http://localhost/tick'))
    let setCookie = opened.headers.get('Set-Cookie')
    assert.ok(setCookie, 'the session was never stored')

    let cookie = setCookie.slice(0, setCookie.indexOf(';'))
    let answers = await Promise.all(
      Array.from({ length: 15 }, () =>
        router.fetch(new Request('http://localhost/tick', { headers: { cookie } })),
      ),
    )

    assert.deepEqual(
      answers.map((answer) => answer.status),
      Array.from({ length: 15 }, () => 200),
    )
  })
})
