import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { describe, it } from 'remix/test'

import { readActivityLink, signActivityLink } from '../../../auth/activity-link.server.ts'
import { activityLinkSecret } from '../../../auth/environment.server.ts'
import { createRosterStore, type RosterStore } from '../../../data/roster.server.ts'
import { activityNotices, activityRounds, rosterPeople } from '../../../data/schema.generated.ts'
import type { ActivityAnswer } from '../../../domain/activity-answer.ts'
import { today } from '../../../domain/roster-list.ts'
import { now } from '../../../domain/time.ts'
import { textOf } from '../../../plain-text.ts'
import { seedRound } from '../../../seed-activity.server.ts'
import { seedRoster } from '../../../seed-roster.server.ts'
import {
  createTestApp,
  seedAdmin,
  TEST_ENVIRONMENT,
  type TestApp,
  type TestBrowser,
} from '../../../test-app.server.ts'

const EVA = 'Eva Adamová'
const MARIE = 'marie@vednemesicnik.test'
const SECRET = activityLinkSecret(TEST_ENVIRONMENT) ?? ''

const linkOf = (roundId: string, answer: ActivityAnswer, secret = SECRET) =>
  `/l/${signActivityLink(secret, { answer, roundId })}/activity`

type Setup = {
  app: TestApp
  ask(options?: Partial<Parameters<typeof seedRound>[1]>): Promise<string>
  person(name?: string): ReturnType<RosterStore['find']>
  press(path: string): Promise<Response>
  roster: RosterStore
  visitor: TestBrowser
}

async function withRoster(run: (setup: Setup) => Promise<void>): Promise<void> {
  let app = await createTestApp()
  try {
    await seedRoster(app)
    let roster = createRosterStore(app.database)
    let visitor = app.browser()
    await run({
      app,
      ask: (options) => seedRound(app, { askedAt: now(), personName: EVA, ...options }),
      person: async (name = EVA) =>
        (await roster.listPeople()).find((one) => one.name === name) ?? null,
      press: (path) => visitor.send(path, new URLSearchParams()),
      roster,
      visitor,
    })
  } finally {
    await app.close()
  }
}

/** Every row an answer could write. */
async function everything({ database }: TestApp) {
  return {
    notices: await database.findMany(activityNotices),
    people: await database.findMany(rosterPeople),
    rounds: await database.findMany(activityRounds),
  }
}

/** The page's answer with its body; its form is there only while the answer waits for the button. */
async function open(visitor: TestBrowser, path: string) {
  let response = await visitor.get(path)
  let html = await response.text()
  return { hasButton: html.includes('<form'), html, response, status: response.status }
}

describe('/l/:key/activity', () => {
  it('shows whose answer it is and writes nothing, however often it is opened', () =>
    withRoster(async ({ app, ask, visitor }) => {
      let roundId = await ask()
      let before = await everything(app)
      for (let answer of ['leave', 'stay', 'stay'] as const) {
        let { hasButton, html, status } = await open(visitor, linkOf(roundId, answer))
        assert.equal(status, 200)
        assert.equal(hasButton, true)
        assert.ok(html.includes(EVA))
        let other = linkOf(roundId, answer === 'leave' ? 'stay' : 'leave')
        assert.ok(html.includes(`href="${other}"`))
      }
      assert.deepEqual(await everything(app), before)
    }))

  it('greets whoever is asked, says why and thanks them before they answer', () =>
    withRoster(async ({ ask, visitor }) => {
      let roundId = await ask()
      for (let answer of ['leave', 'stay'] as const) {
        let { html } = await open(visitor, linkOf(roundId, answer))
        assert.match(html, /Dobrý\sden,.*s\ským můžeme.*<h1.*Děkujeme, že nám dáte vědět/s)
      }
    }))

  it('takes the answer by its button, leads back to the link and ends the same when repeated', () =>
    withRoster(async ({ app, ask, press, visitor }) => {
      let path = linkOf(await ask(), 'stay')
      let answered = await press(path)
      assert.equal(answered.status, 303)
      assert.equal(answered.headers.get('Location'), path)
      assert.deepEqual(
        (await everything(app)).rounds.map(({ outcome }) => outcome),
        ['confirmed'],
      )
      let { hasButton, html, status } = await open(visitor, path)
      assert.equal(status, 200)
      assert.equal(hasButton, false)
      /* The result is read out: the browser moves focus to it after the redirect. */
      assert.match(html, /<h1[^>]*\sautofocus/)

      let once = await everything(app)
      assert.equal((await press(path)).status, 303)
      assert.deepEqual(await everything(app), once)
    }))

  it('takes a leaving: outside the newsroom, still on the roster, changed by nobody', () =>
    withRoster(async ({ ask, person, press, roster, visitor }) => {
      let count = (await roster.listPeople()).length
      let roundId = await ask()
      await press(linkOf(roundId, 'leave'))
      let eva = await person()
      assert.equal(eva?.isInNewsroom, false)
      assert.deepEqual(eva?.leftOn, today())
      assert.equal(eva?.changedBy, null)
      assert.equal((await roster.listPeople()).length, count)
      assert.equal((await open(visitor, linkOf(roundId, 'leave'))).status, 200)
      /* The other link of the same e-mail does not bring them back. */
      assert.equal((await open(visitor, linkOf(roundId, 'stay'))).status, 404)
      await press(linkOf(roundId, 'stay'))
      assert.equal((await person())?.isInNewsroom, false)
    }))

  it('brings back whoever was dropped', () =>
    withRoster(async ({ ask, person, press }) => {
      let roundId = await ask({
        askedAt: now().subtract({ hours: 90 * 24 }),
        endedAt: now(),
        outcome: 'dropped',
      })
      assert.equal((await person())?.isInNewsroom, false)
      await press(linkOf(roundId, 'return'))
      let eva = await person()
      assert.equal(eva?.isInNewsroom, true)
      assert.deepEqual(eva?.cameOn, today())
    }))

  it('changes nothing by an expired link and says so', () =>
    withRoster(async ({ app, ask, press, visitor }) => {
      let roundId = await ask({
        askedAt: now().subtract({ hours: 86 * 24 }),
        outcome: 'confirmed',
      })
      let before = await everything(app)
      for (let answer of ['leave', 'stay'] as const) {
        await press(linkOf(roundId, answer))
        let { hasButton, status } = await open(visitor, linkOf(roundId, answer))
        assert.equal(status, 410)
        assert.equal(hasButton, false)
      }
      assert.deepEqual(await everything(app), before)
    }))

  it('changes nothing by a link that is altered, foreign or of nobody, on one page that names no one', () =>
    withRoster(async ({ app, ask, press, visitor }) => {
      let roundId = await ask()
      let other = await ask({ outcome: 'left', personName: 'Ondřej Beneš' })
      let token = signActivityLink(SECRET, { answer: 'leave', roundId })
      let before = await everything(app)
      let pages = new Set<string>()
      for (let path of [
        `/l/${token.replace('-leave-', '-stay-')}/activity`,
        `/l/${token.slice(0, -4)}/activity`,
        linkOf(roundId, 'leave', 'another-secret-the-app-never-had-000'),
        linkOf(newRowId(), 'leave'),
        '/l/k7Qm2xR4pT9a/activity',
        linkOf(other, 'stay'),
        linkOf(roundId, 'return'),
      ]) {
        await press(path)
        let { hasButton, html, status } = await open(visitor, path)
        assert.equal(status, 404, path)
        assert.equal(hasButton, false)
        pages.add(textOf(/<main.*<\/main>/s.exec(html)?.[0] ?? html))
      }
      assert.equal(pages.size, 1)
      assert.deepEqual(await everything(app), before)
    }))

  it('makes the links of an erased person unusable', () =>
    withRoster(async ({ app, ask, person, press, roster, visitor }) => {
      let path = linkOf(await ask(), 'stay')
      await roster.remove((await person())!.id, now())
      assert.equal((await open(visitor, path)).status, 404)
      assert.equal((await press(path)).status, 303)
      assert.deepEqual((await everything(app)).rounds, [])
    }))

  it('needs no session and no origin, sets no cookie and is neither kept nor passed on', () =>
    withRoster(async ({ app, ask }) => {
      let path = linkOf(await ask(), 'stay')
      let opened = await app.fetch(new Request(`http://localhost:44100${path}`))
      let sent = await app.fetch(
        new Request(`http://localhost:44100${path}`, {
          body: new URLSearchParams(),
          headers: { Origin: 'null' },
          method: 'POST',
        }),
      )
      for (let response of [opened, sent]) {
        assert.equal(response.headers.get('Set-Cookie'), null)
        assert.equal(response.headers.get('Cache-Control'), 'no-store')
        assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer')
        assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow')
      }
      assert.deepEqual(
        (await everything(app)).rounds.map(({ outcome }) => outcome),
        ['confirmed'],
      )
    }))

  it('keeps the token out of the request log', async (testContext) => {
    let lines: string[] = []
    testContext.mock.method(console, 'log', (...parts: unknown[]) => {
      lines.push(parts.map(String).join(' '))
    })
    await withRoster(async ({ ask, press, visitor }) => {
      let path = linkOf(await ask(), 'stay')
      let token = path.split('/')[2]!
      await visitor.get(path)
      await press(path)
      let logged = lines.filter((line) => line.includes('/activity'))
      assert.equal(logged.length, 2)
      assert.ok(logged.every((line) => line.includes('/l/…/activity')))
      assert.equal(lines.join('\n').includes(token), false)
      assert.ok(readActivityLink(SECRET, token) !== null)
    })
  })
})

describe('/l/:key/activity in production', () => {
  const PRODUCTION = {
    APP_ORIGIN: 'https://publikace.vednemesicnik.test',
    NODE_ENV: 'production',
    SESSION_SECRET: 'fake-session-secret',
  }

  it('does not exist, with the secret or without it', async () => {
    let secret = 'the-activity-secret-of-the-test-0000'
    for (let environment of [PRODUCTION, { ...PRODUCTION, ACTIVITY_LINK_SECRET: secret }]) {
      let app = await createTestApp({ environment })
      try {
        await seedRoster(app)
        let roundId = await seedRound(app, { askedAt: now(), personName: EVA })
        let before = await everything(app)
        for (let used of [secret, SECRET]) {
          let path = linkOf(roundId, 'leave', used)
          assert.equal((await app.browser().get(path)).status, 404)
          assert.equal((await app.browser().send(path, new URLSearchParams())).status, 404)
        }
        assert.deepEqual(await everything(app), before)
      } finally {
        await app.close()
      }
    }
  })

  it('still has the day recorded when an editor adds somebody', async () => {
    let app = await createTestApp({ environment: PRODUCTION })
    try {
      await seedRoster(app)
      await seedAdmin(app, MARIE)
      let editor = app.browser()
      await editor.signInAs(MARIE, 'Marie Horáková')
      let roster = createRosterStore(app.database)
      let [role] = await roster.listRoles()
      let sent = await editor.post(
        '/newsroom/new',
        { email: 'alena@external.test', name: 'Alena Bílá', role: role!.id },
        '/newsroom/new',
      )
      assert.equal(sent.status, 303)
      let alena = (await roster.listPeople()).find(({ name }) => name === 'Alena Bílá')
      assert.deepEqual(alena?.cameOn, today())
    } finally {
      await app.close()
    }
  })
})
