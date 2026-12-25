import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { WAITING_BODY_LIMIT } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import type { Database } from 'remix/data-table'
import { after, describe, it } from 'remix/test'

import { type OpenDatabase, openDatabase } from '../../../data/database.server.ts'
import { requests } from '../../../data/schema.generated.ts'
import type { Environment } from '../../../environment.server.ts'
import { askForConfirmation, startDonations, TOMAS } from '../../../fixtures/donations.ts'
import { startMemberships, upload, VERA, withDraft } from '../../../fixtures/memberships.ts'
import { routes } from '../../../routes.ts'
import { createZadosti, type Zadosti } from '../../../zadosti.server.ts'

const ORIGIN = 'http://127.0.0.1:44210'
const PATH = routes.api.portal.waiting.href()
const SECRET = 'portal-secret-of-at-least-thirty-two-characters'

const MARIE = 'marie.horakova@vednemesicnik.test'
const JAKUB = 'jakub.novak@vednemesicnik.test'

const ENVIRONMENT: Environment = {
  ADMIN_EMAIL: MARIE,
  APP_ORIGIN: ORIGIN,
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  NODE_ENV: 'test',
  SOURCE_SECRET_PORTAL: SECRET,
}

const OLDEST = '2026-12-15T09:14:00.000Z'
const NEWER = '2026-12-18T16:40:00.000Z'

const directories: string[] = []
const connections: OpenDatabase[] = []

async function start(environment: Partial<Environment> = {}) {
  let directory = await mkdtemp(join(tmpdir(), 'zadosti-portal-'))
  directories.push(directory)
  let path = join(directory, 'zadosti.sqlite')
  let app = await createZadosti({ ...ENVIRONMENT, ...environment, DATABASE_PATH: path })
  let connection = openDatabase(path)
  connections.push(connection)
  return { app, database: connection.database, path }
}

/** A request from `email` in the state its timestamps give it, with a name and a message. */
async function insert(
  database: Database,
  email: string,
  columns: { verified?: string; done?: string; declined?: string },
) {
  await database.create(requests, {
    account_role: 'member',
    contact_email: email,
    created_at: OLDEST,
    decline_reason: columns.declined === undefined ? null : 'Neznáme.',
    declined_at: columns.declined ?? null,
    done_at: columns.done ?? null,
    first_name: 'Tereza',
    id: newRowId(),
    kind: 'account',
    last_name: 'Vlková',
    message: 'Píšu do rubriky Kultura.',
    verified_at: columns.verified ?? null,
  })
}

/** Asks as Portál does: `{ email }` signed with `secret`, now. */
function ask(app: Zadosti, email: string, secret = SECRET): Promise<Response> {
  let envelope = signEnvelope(secret, JSON.stringify({ email }), Math.floor(Date.now() / 1000))
  return app.fetch(
    new Request(new URL(PATH, ORIGIN), {
      body: JSON.stringify(envelope),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    }),
  )
}

async function cardsOf(response: Response): Promise<unknown[]> {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.getSetCookie().length, 0)
  return ((await response.json()) as { cards: unknown[] }).cards
}

after(async () => {
  for (let connection of connections.splice(0)) await connection.close()
  await Promise.all(directories.map((path) => rm(path, { force: true, recursive: true })))
})

describe('the answer to Portál (POST /api/v1/portal/waiting)', () => {
  it('does not exist without the secret', async () => {
    let { app } = await start({ SOURCE_SECRET_PORTAL: '' })
    try {
      assert.equal((await ask(app, MARIE)).status, 404)
    } finally {
      await app.close()
    }
  })

  it('refuses a wrong secret', async () => {
    let { app } = await start()
    try {
      let response = await ask(app, MARIE, 'another-secret-of-at-least-thirty-two-chars')
      assert.equal(response.status, 401)
      assert.deepEqual(await response.json(), { error: 'invalid_signature' })
    } finally {
      await app.close()
    }
  })

  it('tells the administrator that nothing waits, as a count of 0 with the link', async () => {
    let { app, database } = await start()
    try {
      await insert(database, 'ondrej.benes@external.test', {})
      await insert(database, 'klara.dvorakova@external.test', { done: NEWER, verified: OLDEST })
      assert.deepEqual(await cardsOf(await ask(app, MARIE)), [
        { count: 0, href: `${ORIGIN}/requests?kind=account`, kind: 'requests' },
      ])
    } finally {
      await app.close()
    }
  })

  it('tells the administrator how many wait and since when, and nothing of whom', async () => {
    let { app, database } = await start()
    try {
      await insert(database, 'tereza.vlkova@external.test', { verified: NEWER })
      await insert(database, 'ondrej.benes@external.test', { verified: OLDEST })
      await insert(database, 'klara.dvorakova@external.test', { declined: NEWER, verified: OLDEST })
      let response = await ask(app, ' Marie.Horakova@VedneMesicnik.test ')
      let text = await response.clone().text()
      assert.deepEqual(await cardsOf(response), [
        {
          count: 2,
          href: `${ORIGIN}/requests?kind=account`,
          kind: 'requests',
          oldestAt: '2026-12-15T09:14:00Z',
        },
      ])
      for (let personal of ['external.test', 'Tereza', 'Vlková', 'Kultura', 'member']) {
        assert.equal(text.includes(personal), false, personal)
      }
    } finally {
      await app.close()
    }
  })

  it('tells the donations’ group how many donors wait, and the administrator nothing', async () => {
    let donations = await startDonations({ environment: { SOURCE_SECRET_PORTAL: SECRET } })
    try {
      await askForConfirmation(donations)
      let [card, ...others] = await cardsOf(await ask(donations.app, TOMAS.email))
      assert.deepEqual(others, [])
      let { count, href, kind } = card as Record<string, unknown>
      /* `donations` is the card's name in Portál's catalogue. */
      assert.deepEqual(
        { count, href, kind },
        { count: 1, href: `${ORIGIN}/requests?kind=donation`, kind: 'donations' },
      )
      let administrator = await cardsOf(await ask(donations.app, MARIE))
      assert.deepEqual(
        administrator.map((each) => (each as { kind: string }).kind),
        ['requests'],
      )
    } finally {
      await donations.stop()
    }
  })

  it('tells the leadership how many applications for membership were sent, without the drafts', async () => {
    let zadosti = await startMemberships({ environment: { SOURCE_SECRET_PORTAL: SECRET } })
    try {
      await upload(await withDraft(zadosti))
      await withDraft(zadosti, { email: 'rozepsana@external.test' })
      let cards = await cardsOf(await ask(zadosti.app, VERA.email))
      /* `memberships` is the card's name in Portál's catalogue. */
      assert.deepEqual(
        cards.map((card) => {
          let { count, href, kind } = card as Record<string, unknown>
          return { count, href, kind }
        }),
        [{ count: 1, href: `${ORIGIN}/requests?kind=membership`, kind: 'memberships' }],
      )
    } finally {
      await zadosti.stop()
    }
  })

  it('tells nobody else anything: a member, an address off the domain', async () => {
    let { app, database } = await start()
    try {
      await insert(database, 'tereza.vlkova@external.test', { verified: OLDEST })
      assert.deepEqual(await cardsOf(await ask(app, JAKUB)), [])
      assert.deepEqual(await cardsOf(await ask(app, 'petr.maly@external.test')), [])
    } finally {
      await app.close()
    }
  })

  it('tells an administrator `ADMIN_EMAIL` replaced nothing from the next start', async () => {
    let { app, path } = await start()
    await app.close()
    let replaced = await createZadosti({ ...ENVIRONMENT, ADMIN_EMAIL: JAKUB, DATABASE_PATH: path })
    try {
      assert.deepEqual(await cardsOf(await ask(replaced, MARIE)), [])
      assert.equal((await cardsOf(await ask(replaced, JAKUB))).length, 1)
    } finally {
      await replaced.close()
    }
  })

  it('refuses a form body over the limit unread, on the path as written or percent-encoded', async () => {
    let { app } = await start()
    try {
      for (let path of [PATH, PATH.replace('/api/', '/%61pi/')]) {
        /* Node sends a streamed body only half-duplex, an option the DOM's `RequestInit` lacks. */
        let init: RequestInit & { duplex: 'half' } = {
          body: new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(`a=${'x'.repeat(WAITING_BODY_LIMIT)}`))
              controller.close()
            },
          }),
          duplex: 'half',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          method: 'POST',
        }
        let response = await app.fetch(new Request(new URL(path, ORIGIN), init))
        assert.equal(response.status, 413, path)
      }
    } finally {
      await app.close()
    }
  })

  it('logs the outcome, never the address', async (testContext) => {
    let { app } = await start()
    try {
      let lines: string[] = []
      testContext.mock.method(console, 'log', (line: unknown) => {
        lines.push(String(line))
      })
      await ask(app, MARIE)
      await ask(app, JAKUB)
      let portal = lines.filter((line) => line.startsWith('[portal]'))
      assert.deepEqual(portal, [
        '[portal] portal: account 0 waiting',
        '[portal] portal: nothing, decides no queue',
      ])
      assert.equal(
        lines.some((line) => line.includes('vednemesicnik.test')),
        false,
      )
    } finally {
      await app.close()
    }
  })
})
