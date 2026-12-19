import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { WAITING_BODY_LIMIT } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { sql } from 'remix/data-table'
import { afterEach, describe, it } from 'remix/test'

import { openDatabase } from '../../../data/database.server.ts'
import type { Environment } from '../../../environment.server.ts'
import { now, pragueDate } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import { EVA, JAKUB, MARIE, ORIGIN, startTestApp, type TestApp } from '../../../test-app.server.ts'

const WAITING = '/api/v1/portal/waiting'
const SECRET = 'portal-secret-of-at-least-thirty-two-characters'
const TITLE = 'Redakční rada · prosinec'
const GUEST = 'ondra.cerny@external.test'
const STRANGER = 'karel.novy@vednemesicnik.test'
const HOME = `${ORIGIN}/`

let testApp: TestApp | undefined

type Browser = ReturnType<TestApp['browser']>

afterEach(async () => {
  await testApp?.close()
  testApp = undefined
})

async function start(
  environment: Environment = { SOURCE_SECRET_PORTAL: SECRET },
): Promise<TestApp> {
  testApp = await startTestApp('portal', environment)
  return testApp
}

function inDays(days: number): string {
  return pragueDate(now()).add({ days }).toString()
}

function post(app: TestApp, body: string, headers: Record<string, string> = {}): Promise<Response> {
  return app.app.fetch(
    new Request(new URL(WAITING, ORIGIN), {
      body,
      headers: { 'Content-Type': 'application/json', ...headers },
      method: 'POST',
    }),
  )
}

/** Asks as Portál does: `{ email }` signed with Portál's secret, at `at` seconds. */
function ask(
  app: TestApp,
  email: string,
  options: { at?: number; secret?: string } = {},
): Promise<Response> {
  let at = options.at ?? Math.floor(now().epochMilliseconds / 1000)
  let envelope = signEnvelope(options.secret ?? SECRET, JSON.stringify({ email }), at)
  return post(app, JSON.stringify(envelope))
}

async function cardsOf(response: Response): Promise<Record<string, unknown>[]> {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.getSetCookie().length, 0)
  return ((await response.json()) as { cards: Record<string, unknown>[] }).cards
}

async function signedIn(app: TestApp, account: typeof EVA): Promise<Browser> {
  let browser = app.browser()
  await browser.signIn(account)
  return browser
}

/** Jakub, a member of Výbor spolku, which Marie lists as an organiser group first. */
async function organiser(app: TestApp): Promise<Browser> {
  let marie = await signedIn(app, MARIE)
  let token = await marie.csrfToken(routes.settings.index.href())
  await marie.post(routes.settings.addAccess.href(), {
    _csrf: token,
    email: 'vybor@vednemesicnik.test',
    kind: 'group',
  })
  return signedIn(app, JAKUB)
}

/** _Nová schůzka_ from Jakub, inviting Eva and a guest, voting until `deadline` days from now. */
async function create(browser: Browser, deadline = 5): Promise<string> {
  let html = await (await browser.get(routes.meetings.new.href())).text()
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let submission = /name="submission" type="hidden" value="([^"]+)"/.exec(html)?.[1] ?? ''
  let response = await browser.post(routes.meetings.create.href(), {
    _csrf: csrf,
    deadline: inDays(deadline),
    duration: '90',
    invitee: [EVA.email, GUEST],
    slot_day: [inDays(deadline + 2), inDays(deadline + 9)],
    slot_time: ['18:00', '18:00'],
    submission,
    title: TITLE,
    votes_visible: 'on',
  })
  let key = /^\/m\/([A-Za-z0-9_-]+)$/.exec(response.headers.get('Location') ?? '')?.[1]
  assert.ok(key !== undefined, 'the meeting was created')
  return key
}

async function vote(browser: Browser, key: string): Promise<void> {
  let show = routes.meetings.show.href({ key })
  let html = await (await browser.get(show)).text()
  let ids = [...new Set([...html.matchAll(/name="slot-([a-z0-9]+)"/g)].map((match) => match[1]))]
  let fields: Record<string, string> = { _csrf: await browser.csrfToken(show) }
  for (let id of ids) fields[`slot-${id}`] = 'yes'
  await browser.post(routes.meetings.vote.href({ key }), fields)
}

/** Writes straight into the meeting's row, as time or another screen would have left it. */
async function update(app: TestApp, key: string, change: 'cancelled' | 'confirmed' | 'ended') {
  let opened = openDatabase(app.databaseFile)
  try {
    if (change === 'ended') {
      let yesterday = inDays(-1)
      await opened.database.exec(
        sql`UPDATE meetings SET deadline = ${yesterday} WHERE key = ${key}`,
      )
    } else {
      await opened.database.exec(sql`UPDATE meetings SET state = ${change} WHERE key = ${key}`)
    }
  } finally {
    await opened.close()
  }
}

describe('the answer to Portál (POST /api/v1/portal/waiting)', () => {
  it('does not exist without the secret', async () => {
    let app = await start({})
    let response = await ask(app, EVA.email)
    assert.equal(response.status, 404)
  })

  it('refuses a wrong secret, an old signature and a body too large', async () => {
    let app = await start()
    assert.equal((await ask(app, EVA.email, { secret: `${SECRET}-other` })).status, 401)
    let old = Math.floor(now().epochMilliseconds / 1000) - 600
    assert.equal((await ask(app, EVA.email, { at: old })).status, 401)
    assert.equal((await post(app, 'x'.repeat(5000))).status, 413)
  })

  it('reads a form body itself, under its own limit, on the path as written or percent-encoded', async () => {
    let app = await start()
    for (let path of [WAITING, WAITING.replace('/api/', '/%61pi/')]) {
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
      let response = await app.app.fetch(new Request(new URL(path, ORIGIN), init))
      assert.equal(response.status, 413, path)
    }
  })

  it('is not refused for a missing CSRF token and sets no cookie', async () => {
    let app = await start()
    let response = await ask(app, MARIE.email)
    assert.equal(response.status, 200)
    assert.equal(response.headers.getSetCookie().length, 0)
  })

  it('answers an empty list for an address Schůzky does not know', async () => {
    let app = await start()
    assert.deepEqual(await cardsOf(await ask(app, STRANGER)), [])
  })

  it('counts 0 for somebody known with nothing waiting', async () => {
    let app = await start()
    await signedIn(app, MARIE)
    assert.deepEqual(await cardsOf(await ask(app, MARIE.email)), [
      { count: 0, href: HOME, kind: 'meetings' },
    ])
  })

  it('counts an invitee who has not voted, by the last day of voting, until they vote', async () => {
    let app = await start()
    let jakub = await organiser(app)
    let key = await create(jakub, 5)

    /* Eva has never signed in: the meeting alone makes her known. */
    assert.deepEqual(await cardsOf(await ask(app, EVA.email)), [
      { count: 1, dueOn: inDays(5), href: HOME, kind: 'meetings' },
    ])
    /* The organiser has nothing to do while voting runs. */
    assert.deepEqual(await cardsOf(await ask(app, JAKUB.email)), [
      { count: 0, href: HOME, kind: 'meetings' },
    ])

    await vote(await signedIn(app, EVA), key)
    assert.deepEqual(await cardsOf(await ask(app, EVA.email)), [
      { count: 0, href: HOME, kind: 'meetings' },
    ])
  })

  it('says the nearest last day of voting among several', async () => {
    let app = await start()
    let jakub = await organiser(app)
    await create(jakub, 9)
    await create(jakub, 3)
    let [card] = await cardsOf(await ask(app, EVA.email))
    assert.equal(card?.['count'], 2)
    assert.equal(card?.['dueOn'], inDays(3))
  })

  it('counts the organiser once voting has ended, and the invitee no longer', async () => {
    let app = await start()
    let jakub = await organiser(app)
    let key = await create(jakub, 5)
    await update(app, key, 'ended')

    assert.deepEqual(await cardsOf(await ask(app, JAKUB.email)), [
      { count: 1, href: HOME, kind: 'meetings' },
    ])
    assert.deepEqual(await cardsOf(await ask(app, EVA.email)), [
      { count: 0, href: HOME, kind: 'meetings' },
    ])
  })

  it('counts nothing of a meeting that is cancelled or confirmed', async () => {
    let app = await start()
    let jakub = await organiser(app)
    let cancelled = await create(jakub, 5)
    let confirmed = await create(jakub, 5)
    await update(app, cancelled, 'cancelled')
    await update(app, confirmed, 'confirmed')
    await signedIn(app, EVA)

    assert.deepEqual(await cardsOf(await ask(app, EVA.email)), [
      { count: 0, href: HOME, kind: 'meetings' },
    ])
    assert.deepEqual(await cardsOf(await ask(app, JAKUB.email)), [
      { count: 0, href: HOME, kind: 'meetings' },
    ])
  })

  it('answers counts, a day and a link, never the meeting, its dates or its people', async () => {
    let app = await start()
    let jakub = await organiser(app)
    await create(jakub, 5)
    let body = await (await ask(app, EVA.email)).text()

    let { cards } = JSON.parse(body) as { cards: Record<string, unknown>[] }
    assert.deepEqual(Object.keys(cards[0] ?? {}).sort(), ['count', 'dueOn', 'href', 'kind'])
    for (let leak of [TITLE, 'Redakční', EVA.email, JAKUB.email, GUEST, 'Jakub', inDays(7)]) {
      assert.equal(body.includes(leak), false, `the answer names ${leak}`)
    }
  })
})
