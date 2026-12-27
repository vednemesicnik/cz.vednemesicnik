import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { WAITING_BODY_LIMIT } from '@vednemesicnik/server-kit/portal-waiting.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { afterEach, describe, it, type TestContext } from 'remix/test'

import { now, pragueDay } from '../../../domain/time.ts'
import type { Environment } from '../../../environment.server.ts'
import { routes } from '../../../routes.ts'
import { type SeededTask, seedTasks, workOf } from '../../../seed-tasks.server.ts'
import {
  addBoard,
  EVA,
  JANA,
  MARIE,
  ORIGIN,
  startTestApp,
  type TestApp,
  TOMAS,
} from '../../../test-app.server.ts'

const WAITING = routes.api.portal.waiting.href()
const SECRET = 'portal-secret-of-at-least-thirty-two-characters'
const MY = `${ORIGIN}/my`
const HOME = `${ORIGIN}/`
const VSICHNI = 'vsichni@vednemesicnik.test'
const WEB = 'web@vednemesicnik.test'

/** In `vsichni@` only where a test adds them, and never signed in to Úkoly. */
const NEWCOMER = 'karel.novy@vednemesicnik.test'

let testApp: TestApp | undefined

afterEach(async () => {
  await testApp?.close()
  testApp = undefined
})

function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 40, isReady: true, title, ...changes }
}

function takenBy(who: 'jana' | 'marie', title: string, dueInDays?: number): SeededTask {
  return task(title, { dueInDays, steps: [{ by: who, daysAgo: 4, move: 'take' }] })
}

/** Two of Jana's, one free, and none of what is over or in the backlog. */
const SPOLEK_TASKS: readonly SeededTask[] = [
  takenBy('jana', 'Obvolat tiskárny', 9),
  task('Prodloužit doménu', { dueInDays: 5, steps: workOf('jana', { started: 2, taken: 3 }) }),
  task('Sehnat korektora', { dueInDays: 1 }),
  task('Zaplatit hosting', {
    dueInDays: -2,
    steps: workOf('jana', { done: 1, started: 2, taken: 3 }),
  }),
  task('Zajistit autobus', {
    steps: [
      { by: 'jana', daysAgo: 4, move: 'take' },
      { by: 'marie', daysAgo: 1, move: { move: 'cancel', reason: null } },
    ],
  }),
  task('Koupit samolepky', { isReady: false }),
]

/** One of Jana's and two free. */
const WEB_TASKS: readonly SeededTask[] = [
  takenBy('jana', 'Domluvit focení'),
  task('Popsat fotky'),
  task('Opravit odkazy'),
]

const BOARDS = {
  archiv: { group: 'redakce', name: 'Archiv', tasks: SPOLEK_TASKS },
  sefredakce: {
    group: 'sefredaktorstvo',
    name: 'Šéfredakce',
    tasks: [takenBy('marie', 'Projít uzávěrky', 2), task('Napsat úvodník')],
  },
  spolek: { group: 'vsichni', name: 'Spolek', tasks: SPOLEK_TASKS },
  web: { group: 'web', name: 'Web', tasks: WEB_TASKS },
} as const

type BoardKey = keyof typeof BOARDS

/** The app with these boards and their tasks; `archiv` is closed once it has them. */
async function start(
  keys: readonly BoardKey[] = [],
  environment: Environment = { SOURCE_SECRET_PORTAL: SECRET },
): Promise<TestApp> {
  testApp = await startTestApp('portal', environment)
  if (keys.length === 0) return testApp
  let marie = testApp.browser()
  await marie.signIn(MARIE)
  for (let key of keys) {
    let { group, name, tasks } = BOARDS[key]
    await addBoard(marie, { group, key, name })
    await seedTasks(testApp.database, key, tasks)
  }
  if (keys.includes('archiv')) {
    await marie.post(routes.settings.boards.close.href({ key: 'archiv' }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
  }
  return testApp
}

function inDays(days: number): string {
  return pragueDay(now()).add({ days }).toString()
}

function post(app: TestApp, body: string): Promise<Response> {
  return app.app.fetch(
    new Request(new URL(WAITING, ORIGIN), {
      body,
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    }),
  )
}

/** Asks as Portál does: `{ email }` signed with its secret, at `at` seconds. */
function ask(
  app: TestApp,
  email: string,
  options: { at?: number; secret?: string } = {},
): Promise<Response> {
  let at = options.at ?? Math.floor(now().epochMilliseconds / 1000)
  let envelope = signEnvelope(options.secret ?? SECRET, JSON.stringify({ email }), at)
  return post(app, JSON.stringify(envelope))
}

async function cardsFor(app: TestApp, email: string): Promise<Record<string, unknown>[]> {
  let response = await ask(app, email)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.getSetCookie().length, 0)
  return ((await response.json()) as { cards: Record<string, unknown>[] }).cards
}

function mine(count: number, dueInDays?: number): Record<string, unknown> {
  return {
    count,
    ...(dueInDays === undefined ? {} : { dueOn: inDays(dueInDays) }),
    href: MY,
    kind: 'my-tasks',
  }
}

function free(count: number): Record<string, unknown> {
  return { count, href: HOME, kind: 'free-tasks' }
}

describe('the call of Portál (POST /api/v1/portal/waiting)', () => {
  it('does not exist without the secret', async () => {
    assert.equal((await ask(await start([], {}), JANA.email)).status, 404)
  })

  it('refuses a wrong secret and an old signature', async () => {
    let app = await start()
    assert.equal((await ask(app, JANA.email, { secret: `${SECRET}-other` })).status, 401)
    let old = Math.floor(now().epochMilliseconds / 1000) - 600
    assert.equal((await ask(app, JANA.email, { at: old })).status, 401)
  })

  it('reads the body itself, under a limit smaller than a form’s, however the path is written', async () => {
    let app = await start()
    for (let path of [WAITING, WAITING.replace('/api/', '/%61pi/')]) {
      let response = await app.app.fetch(
        new Request(new URL(path, ORIGIN), {
          body: `a=${'x'.repeat(WAITING_BODY_LIMIT)}`,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          method: 'POST',
        }),
      )
      assert.equal(response.status, 413, path)
    }
  })
})

describe('what Úkoly answers Portál', () => {
  it('counts the tasks a person solves, by the nearest deadline, and the free ones on all their boards', async () => {
    let app = await start(['spolek', 'web', 'sefredakce'])
    assert.deepEqual(await cardsFor(app, JANA.email), [mine(3, 5), free(3)])
    assert.deepEqual(await cardsFor(app, TOMAS.email), [mine(0), free(2)])
  })

  it('leaves the deadline out when no task of theirs has one', async () => {
    let app = await start(['web'])
    assert.deepEqual(await cardsFor(app, JANA.email), [mine(1), free(2)])
  })

  it('counts nothing of a closed board, nor of one an administrator only reads', async () => {
    let app = await start(['web', 'archiv', 'sefredakce'])
    assert.deepEqual(await cardsFor(app, JANA.email), [mine(1), free(2)])
    /* Marie solves a task of Šéfredakce, whose group she is not in. */
    assert.deepEqual(await cardsFor(app, MARIE.email), [mine(0), free(2)])
  })

  it('answers an empty list for somebody in no open board’s group', async () => {
    let app = await start(['spolek', 'archiv'])
    assert.deepEqual(await cardsFor(app, EVA.email), [])
    app.membership.setMembers('redakce@vednemesicnik.test', [NEWCOMER])
    assert.deepEqual(await cardsFor(app, NEWCOMER), [])
  })

  it('tells a member who never signed in what is free', async () => {
    let app = await start(['spolek'])
    app.membership.setMembers(VSICHNI, [NEWCOMER])
    assert.deepEqual(await cardsFor(app, NEWCOMER), [mine(0), free(1)])
  })

  it('answers counts, a day and a link, and logs no address', async (testContext: TestContext) => {
    let app = await start(['spolek', 'web'])
    let log = testContext.mock.method(console, 'log', () => {})
    let body = await (await ask(app, JANA.email)).text()
    for (let leak of ['Prodloužit', 'Sehnat', 'Spolek', 'spolek', 'Jana', JANA.email]) {
      assert.equal(body.includes(leak), false, `the answer names ${leak}`)
    }
    let lines = log.mock.calls.map((call) => call.arguments.join(' ')).join('\n')
    assert.match(lines, /\[portal\] portal: 3 of theirs, 3 free/)
    assert.equal(lines.includes(JANA.email), false)
  })
})

describe('what Úkoly answers Portál while a group cannot be checked', () => {
  it('leaves that board out of both counts', async () => {
    let app = await start(['spolek', 'web'])
    app.membership.setGroupMode(WEB, 'unavailable')
    assert.deepEqual(await cardsFor(app, JANA.email), [mine(2, 5), free(1)])
  })

  it('says no 0 it is not sure of', async () => {
    let app = await start(['spolek', 'web'])
    app.membership.setGroupMode(WEB, 'unavailable')
    assert.deepEqual(await cardsFor(app, TOMAS.email), [free(1)])
  })

  it('answers an empty list when none can be checked', async () => {
    let app = await start(['spolek', 'web'])
    app.membership.setMode('unavailable')
    assert.deepEqual(await cardsFor(app, JANA.email), [])
  })

  it('counts a group the script does not know as one they are not in', async () => {
    let app = await start(['spolek', 'web'])
    app.membership.setGroupMode(WEB, 'unknown-group')
    assert.deepEqual(await cardsFor(app, TOMAS.email), [mine(0), free(1)])
  })

  it('is sure of its 0 while only a closed board’s group cannot be checked', async () => {
    let app = await start(['spolek', 'archiv'])
    app.membership.setGroupMode('redakce@vednemesicnik.test', 'unavailable')
    assert.deepEqual(await cardsFor(app, TOMAS.email), [mine(0), free(1)])
  })
})
