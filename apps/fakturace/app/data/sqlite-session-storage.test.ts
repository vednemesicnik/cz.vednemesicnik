import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { DatabaseSync } from 'node:sqlite'
import { describe, it } from 'remix/test'
import { createCookie } from 'remix/cookie'
import { session } from 'remix/middleware/session'
import { createSession, Session } from 'remix/session'
import { createRouter } from 'remix/router'

import { EDITOR_SESSION_KEY, DEVICE_SESSION_KEY } from '../auth/session.server.ts'
import { now } from '../domain/dates.ts'
import {
  createSqliteInvoiceRepository,
  openInvoiceDatabase,
} from './sqlite-invoice-repository.server.ts'
import { createSqliteSessionStorage } from './sqlite-session-storage.server.ts'

/**
 * The session store, and the race it exists to end.
 *
 * `createFsSessionStorage` rewrote a whole file per save and had no lock, so a read landing
 * inside that window parsed an empty file and answered a bare 500. The reproduction
 * is at the bottom, with assertions.
 */

function fresh(): { database: DatabaseSync; store: ReturnType<typeof createSqliteSessionStorage> } {
  let database = openInvoiceDatabase(':memory:')
  return { database, store: createSqliteSessionStorage(database) }
}

function countRows(database: DatabaseSync): number {
  let row = database.prepare('SELECT COUNT(*) AS count FROM sessions').get() as
    | Record<string, unknown>
    | undefined

  return Number(row?.['count'] ?? 0)
}

/** An account to hang sessions off, because `sessions.account_id` is a foreign key. */
async function account(database: DatabaseSync, email: string, providerId: string) {
  return await createSqliteInvoiceRepository(database, null).upsertGoogleAccount(
    { displayName: email, email, providerId },
    now(),
  )
}

describe('the SQLite session store', () => {
  it('writes nothing for a session nobody touched', async () => {
    let { database, store } = fresh()

    assert.equal(await store.save(createSession()), null)
    assert.equal(countRows(database), 0)
  })

  it('stores the bag and reads it back', async () => {
    let { store } = fresh()
    let written = createSession()
    written.set('note', 'ahoj')

    let cookie = await store.save(written)
    assert.equal(cookie, written.id)

    let read = await store.read(cookie)
    assert.equal(read.id, written.id)
    assert.equal(read.get('note'), 'ahoj')
  })

  it('drops the row on destroy and clears the cookie', async () => {
    let { database, store } = fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)

    written.destroy()

    assert.equal(await store.save(written), '')
    assert.equal(countRows(database), 0)
  })

  /* Sign-in and sign-out both rotate. The row under the old id has to go, or a session
     fixed before either would still be a session. */
  it('deletes the row the id was rotated away from', async () => {
    let { database, store } = fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)

    let old = written.id
    written.regenerateId(true)
    await store.save(written)

    assert.equal(countRows(database), 1)
    assert.equal((await store.read(old)).id === old, false)
    assert.equal((await store.read(written.id)).get('note'), 'ahoj')
  })

  it('treats an expired row as no row at all, and sweeps it on the next open', async () => {
    let { database, store } = fresh()
    let written = createSession()
    written.set('note', 'ahoj')
    await store.save(written)

    // Aged by hand, because twelve hours is not a thing a test can wait for.
    database
      .prepare('UPDATE sessions SET expires_at = ? WHERE id = ?')
      .run(now().subtract({ hours: 1 }).toString(), written.id)

    let read = await store.read(written.id)
    assert.notEqual(read.id, written.id)
    assert.equal(read.get('note'), undefined)

    createSqliteSessionStorage(database)
    assert.equal(countRows(database), 0)
  })

  /* The columns are a projection of the bag, because a `SessionStorage` is never handed the
     request — see the note in the store. */
  it('lifts the account and the device out of the session itself', async () => {
    let { database, store } = fresh()
    let marek = await account(database, 'marek@vednemesicnik.test', 'google-marek')

    let written = createSession()
    written.set(EDITOR_SESSION_KEY, {
      authorizedUntil: Date.now(),
      displayName: 'Marek Vzorový',
      email: marek.email,
      id: marek.id,
    })
    written.set(DEVICE_SESSION_KEY, { ip: '10.0.0.7', userAgent: 'Chrome' })
    await store.save(written)

    let stored = database
      .prepare('SELECT account_id, ip, user_agent FROM sessions WHERE id = ?')
      .get(written.id) as Record<string, unknown>

    assert.equal(stored['account_id'], marek.id)
    assert.equal(stored['ip'], '10.0.0.7')
    assert.equal(stored['user_agent'], 'Chrome')
  })

  it('leaves the account empty while nobody has signed in', async () => {
    let { database, store } = fresh()
    let written = createSession()
    written.set('csrf', 'token')
    await store.save(written)

    let stored = database
      .prepare('SELECT account_id FROM sessions WHERE id = ?')
      .get(written.id) as Record<string, unknown> | undefined

    assert.equal(stored?.['account_id'], null)
  })
})

describe('listing and ending sign-ins', () => {
  async function signedIn(
    store: ReturnType<typeof createSqliteSessionStorage>,
    id: string,
    accountId: string,
  ) {
    let written = createSession()
    written.set(EDITOR_SESSION_KEY, {
      authorizedUntil: Date.now(),
      displayName: 'Kdokoli',
      email: `${accountId}@external.test`,
      id: accountId,
    })
    written.set(DEVICE_SESSION_KEY, { ip: null, userAgent: id })
    await store.save(written)

    return written.id
  }

  it("lists only this account's own, most recent first", async () => {
    let { database, store } = fresh()
    let marek = await account(database, 'marek@vednemesicnik.test', 'google-marek')
    let lucie = await account(database, 'lucie@vednemesicnik.test', 'google-lucie')

    let mine = await signedIn(store, 'laptop', marek.id)
    await signedIn(store, 'phone', marek.id)
    await signedIn(store, 'hers', lucie.id)

    let listed = await store.listSignIns(marek.id, now())

    assert.equal(listed.length, 2)
    assert.ok(listed.some((signIn) => signIn.id === mine))
    assert.deepEqual([...listed].map((signIn) => signIn.userAgent).sort(), ['laptop', 'phone'])
  })

  it('refuses to end a row belonging to somebody else', async () => {
    let { database, store } = fresh()
    let marek = await account(database, 'marek@vednemesicnik.test', 'google-marek')
    let lucie = await account(database, 'lucie@vednemesicnik.test', 'google-lucie')

    let hers = await signedIn(store, 'hers', lucie.id)

    assert.equal(await store.endSignIn(marek.id, hers), false)
    assert.equal((await store.listSignIns(lucie.id, now())).length, 1)
  })

  /*
   * The one that makes ending a sign-in mean anything.
   *
   * A save used to be an upsert, so a request already in flight wrote its row back after it
   * had been ended — same id, editor still in the bag, a fresh twelve hours. Ending would
   * then have worked only against a browser that happened to be idle, which is the opposite
   * of the case the block exists for: somebody else's computer, in use.
   */
  it('does not write back a sign-in ended while a request was in flight', async () => {
    let { database, store } = fresh()
    let marek = await account(database, 'marek@vednemesicnik.test', 'google-marek')
    let id = await signedIn(store, 'laptop', marek.id)

    // The other browser starts a slow request and reads its session.
    let inflight = await store.read(id)

    assert.equal(await store.endSignIn(marek.id, id), true)

    // …and finishes. Every request dirties the session, so every request saves.
    inflight.unset('toast')

    assert.equal(await store.save(inflight), '', 'the browser is told its session is gone')
    assert.equal((await store.listSignIns(marek.id, now())).length, 0)
    assert.equal((await store.read(id)).get(EDITOR_SESSION_KEY), undefined)
  })

  it('ends every other row and keeps the one asking', async () => {
    let { database, store } = fresh()
    let marek = await account(database, 'marek@vednemesicnik.test', 'google-marek')

    let mine = await signedIn(store, 'laptop', marek.id)
    await signedIn(store, 'phone', marek.id)
    await signedIn(store, 'tablet', marek.id)

    assert.equal(await store.endOtherSignIns(marek.id, mine), 2)

    let left = await store.listSignIns(marek.id, now())
    assert.deepEqual(
      left.map((signIn) => signIn.id),
      [mine],
    )
  })
})

/*
 * Fifteen requests carrying one cookie, in flight together: against
 * the filesystem store three of them answered 500 on an average run, and a different three
 * each time. A row is written in one statement, so there is no torn read to catch.
 */
describe('concurrent requests on one session', () => {
  it('answers fifteen parallel requests fifteen times 200', async () => {
    let { store } = fresh()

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
