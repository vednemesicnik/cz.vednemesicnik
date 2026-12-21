import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'

import { type OpenDatabase, openDatabase } from '../../data/database.server.ts'
import { requests } from '../../data/schema.generated.ts'
import { pragueDate } from '../../domain/time.ts'
import type { Environment } from '../../environment.server.ts'
import { routes } from '../../routes.ts'
import { createZadosti, type Zadosti } from '../../zadosti.server.ts'
import { STATUS_BODY_LIMIT } from './controller.ts'

const ORIGIN = 'http://127.0.0.1:44210'
const PATH = routes.api.requestStatus.href()

const SECRET = 'schuzky-secret-of-at-least-32-chars'

const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: 'marie.horakova@vednemesicnik.test',
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  NODE_ENV: 'test',
  STATUS_SECRET_SCHUZKY: SECRET,
}

/* The day the waiting request's code was entered; Prague is still on the same day at 08:00 UTC. */
const VERIFIED_AT = '2026-11-23T08:00:00.000Z'

/** An envelope as Schůzky's server signs it, now, for `email`. */
function envelopeFor(email: unknown, secret = SECRET, timestamp = Math.floor(Date.now() / 1000)) {
  return JSON.stringify(signEnvelope(secret, JSON.stringify({ email }), timestamp))
}

/** A server's call: no cookie, no `Origin`, no `Sec-Fetch-Site`. */
function call(app: Zadosti, body: BodyInit, headers: Record<string, string> = {}) {
  return app.fetch(
    new Request(new URL(PATH, ORIGIN), {
      body,
      headers: { 'Content-Type': 'application/json', ...headers },
      method: 'POST',
    }),
  )
}

const directories: string[] = []

async function start(environment: Partial<Environment> = {}) {
  let directory = await mkdtemp(join(tmpdir(), 'zadosti-status-'))
  directories.push(directory)
  let path = join(directory, 'zadosti.sqlite')
  let app = await createZadosti({ ...ENVIRONMENT, ...environment, DATABASE_PATH: path })
  return { app, connection: openDatabase(path) }
}

let app: Zadosti
let connection: OpenDatabase

/** A request from `email` in the state its timestamps give it. */
async function insert(
  email: string,
  columns: { verified?: string; done?: string; declined?: string },
) {
  await connection.database.create(requests, {
    account_role: 'member',
    contact_email: email,
    created_at: VERIFIED_AT,
    decline_reason: columns.declined === undefined ? null : 'Neznáme.',
    declined_at: columns.declined ?? null,
    done_at: columns.done ?? null,
    first_name: 'Petr',
    id: newRowId(),
    kind: 'account',
    last_name: 'Malý',
    verified_at: columns.verified ?? null,
  })
}

describe('the status API', () => {
  before(async () => {
    ;({ app, connection } = await start())
    await insert('petr.maly@external.test', { verified: VERIFIED_AT })
    await insert('eva.svobodova@external.test', {})
    await insert('lenka.hola@external.test', { done: VERIFIED_AT, verified: VERIFIED_AT })
    await insert('tomas.dvorak@external.test', { declined: VERIFIED_AT, verified: VERIFIED_AT })
  })

  after(async () => {
    await connection.close()
    await app.close()
    await Promise.all(directories.map((path) => rm(path, { force: true, recursive: true })))
  })

  it('tells a signed caller that a request waits, and since which day, in any case', async () => {
    let response = await call(app, envelopeFor('Petr.Maly@External.test'))

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.equal(response.headers.get('Set-Cookie'), null)
    assert.deepEqual(await response.json(), {
      ok: true,
      pending: true,
      since: pragueDate(Temporal.Instant.from(VERIFIED_AT)),
    })
  })

  it('says only “not pending” for unverified, done, declined and never', async () => {
    for (let email of [
      'eva.svobodova@external.test',
      'lenka.hola@external.test',
      'tomas.dvorak@external.test',
      'nikdo@external.test',
    ]) {
      let response = await call(app, envelopeFor(email))
      assert.equal(response.status, 200, email)
      assert.deepEqual(await response.json(), { ok: true, pending: false }, email)
    }
  })

  it('refuses a call it cannot verify with invalid_signature', async () => {
    let stale = Math.floor(Date.now() / 1000) - 301
    for (let body of [
      envelopeFor('petr.maly@external.test', 'another-secret-nobody-was-given!!'),
      envelopeFor('petr.maly@external.test', SECRET, stale),
      'not json',
      '',
    ]) {
      let response = await call(app, body)
      assert.equal(response.status, 401, body)
      assert.equal(response.headers.get('Cache-Control'), 'no-store')
      assert.deepEqual(await response.json(), { error: 'invalid_signature', ok: false })
    }
  })

  it('refuses a signed payload that names no address with invalid_payload', async () => {
    for (let email of ['petr', '', 42, null, 'petr maly@external.test']) {
      let response = await call(app, envelopeFor(email))
      assert.equal(response.status, 400, String(email))
      assert.deepEqual(await response.json(), { error: 'invalid_payload', ok: false })
    }
  })

  it('refuses a body over 4 KiB unread, with or without its length', async () => {
    let large = 'x'.repeat(STATUS_BODY_LIMIT + 1)
    let declared = await call(app, large, { 'Content-Length': String(large.length) })
    assert.equal(declared.status, 413)
    assert.deepEqual(await declared.json(), { error: 'too_large', ok: false })

    let stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('x'.repeat(STATUS_BODY_LIMIT)))
        controller.enqueue(new TextEncoder().encode('x'))
        controller.close()
      },
    })
    /* Node sends a streamed body only half-duplex, an option the DOM's `RequestInit` lacks. */
    let init: RequestInit & { duplex: 'half' } = { body: stream, duplex: 'half', method: 'POST' }
    let chunked = await app.fetch(new Request(new URL(PATH, ORIGIN), init))
    assert.equal(chunked.status, 413)

    /* A form's content type must not hand the body to a parser with a larger limit first, on the
       path as written or percent-encoded, which the router decodes before it matches. */
    for (let path of [PATH, PATH.replace('/api/', '/%61pi/')]) {
      let asForm = await app.fetch(
        new Request(new URL(path, ORIGIN), {
          ...init,
          body: new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(`a=${'x'.repeat(STATUS_BODY_LIMIT)}`))
              controller.close()
            },
          }),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }),
      )
      assert.equal(asForm.status, 413, path)
      assert.deepEqual(await asForm.json(), { error: 'too_large', ok: false })
    }
  })

  it('lets a server’s call through and refuses a browser’s from another site', async () => {
    let fromAnotherSite = await call(app, envelopeFor('petr.maly@external.test'), {
      'Sec-Fetch-Site': 'cross-site',
    })
    assert.equal(fromAnotherSite.status, 403)
  })

  it('logs the caller and the answer, never the address', async (testContext) => {
    let lines: string[] = []
    testContext.mock.method(console, 'log', (line: string) => {
      lines.push(String(line))
    })

    await call(app, envelopeFor('petr.maly@external.test'))
    await call(app, envelopeFor('nikdo@external.test'))
    await call(app, 'not json')

    let status = lines.filter((line) => line.startsWith('[status]'))
    assert.deepEqual(status, [
      '[status] schuzky: pending',
      '[status] schuzky: not pending',
      '[status] refused: invalid_signature',
    ])
    assert.equal(
      lines.some((line) => line.includes('external.test')),
      false,
    )
  })
})

describe('the status API without a caller configured', () => {
  it('refuses every call', async () => {
    let running = await start({ STATUS_SECRET_SCHUZKY: '' })
    try {
      let response = await call(running.app, envelopeFor('petr.maly@external.test'))
      assert.equal(response.status, 401)
      assert.deepEqual(await response.json(), { error: 'invalid_signature', ok: false })
    } finally {
      await running.connection.close()
      await running.app.close()
    }
  })
})
