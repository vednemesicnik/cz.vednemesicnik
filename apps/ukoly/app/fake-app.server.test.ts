import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { FAKE_ENVELOPE_SECRET } from '@vednemesicnik/server-kit/fake-envelope-secret.ts'
import { createTestBrowser, textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { after, before, describe, it } from 'remix/test'

import { CONTROLS_PATH, createFakeApp, type FakeApp } from './fake-app.server.ts'
import { FAKE_ACCOUNTS } from './fake-people.ts'
import { routes } from './routes.ts'

const ORIGIN = 'http://127.0.0.1:44510'

let fakeApp: FakeApp

function fetchPath(path: string) {
  return fakeApp.fetch(new Request(new URL(path, ORIGIN)))
}

describe('the fake app', () => {
  before(async () => {
    fakeApp = await createFakeApp({
      APP_ORIGIN: ORIGIN,
      DATABASE_PATH: './db/never-opened.sqlite',
      NODE_ENV: 'test',
    })
  })

  after(async () => {
    await fakeApp.close()
  })

  it('answers its controls itself', async () => {
    let response = await fetchPath(CONTROLS_PATH)

    assert.equal(response.status, 200)
    assert.match(await response.text(), /Úkoly on fakes/)
  })

  it('has nothing under its controls but the page itself', async () => {
    let response = await fetchPath(`${CONTROLS_PATH}/anything`)

    assert.equal(response.status, 404)
  })

  it('passes every other path to the app', async () => {
    let response = await fetchPath('/')

    assert.equal(response.status, 303)
    assert.match(response.headers.get('Location') ?? '', /^\/sign-in\/google\?/)
  })

  it('signs in as the account its controls choose, on boards for every state', async () => {
    let browser = createTestBrowser({
      fetch: (request) => fakeApp.fetch(request),
      origin: ORIGIN,
      signIn: {
        google: { answerAs() {} },
        page: routes.signIn.href(),
        start: routes.google.start.href(),
      },
    })
    await browser.signIn()
    let settings = await textOf(browser.get(routes.settings.index.href()))
    assert.match(settings, /Marie Horáková/)
    assert.match(settings, /nejste ve skupině/)
    assert.match(settings, /ve skupině grafika@vednemesicnik\.test/)
    assert.match(settings, />Zavřená</)

    let switched = await browser.post(`${CONTROLS_PATH}/google`, { as: 'outsider' })
    assert.equal(switched.status, 303)
    await browser.signIn()
    assert.match(await textOf(browser.get(routes.home.href())), /Nemáte žádnou nástěnku/)
  })

  it('answers Portál’s fake with both cards for a member, and with none for the outsider', async () => {
    let kindsFor = async (email: string) => {
      let envelope = signEnvelope(
        FAKE_ENVELOPE_SECRET,
        JSON.stringify({ email }),
        Math.floor(Date.now() / 1000),
      )
      let response = await fakeApp.fetch(
        new Request(new URL(routes.api.portal.waiting.href(), ORIGIN), {
          body: JSON.stringify(envelope),
          method: 'POST',
        }),
      )
      assert.equal(response.status, 200)
      let { cards } = (await response.json()) as { cards: { kind: string }[] }
      return cards.map(({ kind }) => kind)
    }
    assert.deepEqual(await kindsFor(FAKE_ACCOUNTS.member.email), ['my-tasks', 'free-tasks'])
    assert.deepEqual(await kindsFor(FAKE_ACCOUNTS.outsider.email), [])
  })

  it('refuses a choice it does not have', async () => {
    let response = await fakeApp.fetch(
      new Request(new URL(`${CONTROLS_PATH}/membership`, ORIGIN), {
        body: new URLSearchParams({ mode: 'sometimes' }),
        method: 'POST',
      }),
    )
    assert.equal(response.status, 400)
  })

  it('prints its addresses on the origin it was given', () => {
    assert.deepEqual(fakeApp.addresses(), {
      app: 'http://127.0.0.1:44510/',
      controls: 'http://127.0.0.1:44510/_fake',
    })
  })
})
