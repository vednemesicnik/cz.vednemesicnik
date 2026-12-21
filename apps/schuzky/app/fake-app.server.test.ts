import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { CONTROLS_PATH, createFakeApp, type FakeApp } from './fake-app.server.ts'

let fakeApp: FakeApp

function fetchPath(path: string) {
  return fakeApp.fetch(new Request(new URL(path, 'http://127.0.0.1:44310')))
}

describe('the fake app', () => {
  before(async () => {
    fakeApp = await createFakeApp({
      APP_ORIGIN: 'http://127.0.0.1:44310',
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
    assert.match(await response.text(), /Schůzky on fakes/)
  })

  it('has nothing under its controls but the page itself', async () => {
    let response = await fetchPath(`${CONTROLS_PATH}/anything`)

    assert.equal(response.status, 404)
  })

  it('passes every other path to the app', async () => {
    let response = await fetchPath('/sign-in')

    assert.equal(response.status, 200)
    assert.match(await response.text(), /<title>Přihlášení · Schůzky<\/title>/)
  })

  it('signs in as the account switched on, the first administrator until then', async () => {
    let start = await fetchPath('/sign-in/google')
    let callback = await fetchPath(start.headers.get('Location') ?? '')
    assert.equal(callback.headers.get('Location'), '/')

    let switched = await fakeApp.fetch(
      new Request(new URL(`${CONTROLS_PATH}/google`, 'http://127.0.0.1:44310'), {
        body: new URLSearchParams({ as: 'personal' }),
        method: 'POST',
      }),
    )
    assert.equal(switched.status, 303)
    let refused = await fetchPath('/sign-in/google/callback')
    assert.equal(refused.headers.get('Location'), '/sign-in?error=domain')
  })

  it('switches the consent for the app’s account and revokes its token', async () => {
    let post = (path: string, fields: Record<string, string> = {}) =>
      fakeApp.fetch(
        new Request(new URL(`${CONTROLS_PATH}/${path}`, 'http://127.0.0.1:44310'), {
          body: new URLSearchParams(fields),
          method: 'POST',
        }),
      )

    assert.equal((await post('account', { mode: 'cancelled' })).status, 303)
    assert.match(
      await (await fetchPath(CONTROLS_PATH)).text(),
      /The consent is cancelled<\/button>\s*<strong>/,
    )
    assert.equal((await post('account/revoke')).status, 303)
    assert.equal((await post('account/nothing')).status, 404)
  })

  it('switches the membership service', async () => {
    await fakeApp.fetch(
      new Request(new URL(`${CONTROLS_PATH}/membership`, 'http://127.0.0.1:44310'), {
        body: new URLSearchParams({ mode: 'unavailable' }),
        method: 'POST',
      }),
    )
    assert.match(
      await (await fetchPath(CONTROLS_PATH)).text(),
      /Does not answer \(unavailable\)<\/button>\s*<strong>/,
    )
  })

  it('switches the calendar and lists its events', async () => {
    let page = await (await fetchPath(CONTROLS_PATH)).text()
    assert.match(page, /<h2>Calendar<\/h2>/)
    assert.match(page, /No event yet\./)
    await fakeApp.fetch(
      new Request(new URL(`${CONTROLS_PATH}/calendar`, 'http://127.0.0.1:44310'), {
        body: new URLSearchParams({ mode: 'loses' }),
        method: 'POST',
      }),
    )
    assert.match(
      await (await fetchPath(CONTROLS_PATH)).text(),
      /Creates, changes, strips or deletes the event and loses the answer<\/button>\s*<strong>/,
    )
  })

  it('switches the calendars shared with the app’s account', async () => {
    let post = (path: string, fields: Record<string, string> = {}) =>
      fakeApp.fetch(
        new Request(new URL(`${CONTROLS_PATH}/shared-calendars${path}`, 'http://127.0.0.1:44310'), {
          body: new URLSearchParams(fields),
          method: 'POST',
        }),
      )
    let controls = async () => (await fetchPath(CONTROLS_PATH)).text()
    let id = 'akce-spolku@group.calendar.vednemesicnik.test'

    assert.equal((await post('', { mode: 'unavailable' })).status, 303)
    assert.equal((await post('/change', { change: 'rename', id })).status, 303)
    assert.match(await controls(), /Akce spolku \(přejmenovaný\)/)
    assert.equal((await post('/none')).status, 303)
    assert.equal((await post('/nothing')).status, 404)
  })

  it('switches Žádosti and the day a request waits since', async () => {
    await fakeApp.fetch(
      new Request(new URL(`${CONTROLS_PATH}/zadosti`, 'http://127.0.0.1:44310'), {
        body: new URLSearchParams({ mode: 'pending', since: '2026-12-01' }),
        method: 'POST',
      }),
    )
    let page = await (await fetchPath(CONTROLS_PATH)).text()
    assert.match(page, /A request waits, since the day below<\/button>\s*<strong>/)
    assert.match(page, /name="since" value="2026-12-01"/)
  })

  it('puts something into a member’s calendar, stops sharing it, slows it down and empties it', async () => {
    let post = (path: string, fields: Record<string, string>) =>
      fakeApp.fetch(
        new Request(new URL(`${CONTROLS_PATH}/calendar/${path}`, 'http://127.0.0.1:44310'), {
          body: new URLSearchParams(fields),
          method: 'POST',
        }),
      )
    let page = async () => (await fetchPath(CONTROLS_PATH)).text()
    let person = 'eva.mala@vednemesicnik.test'

    await post('busy', { from: '2026-12-09T18:00', person, to: '2026-12-09T20:00' })
    assert.match(await page(), /2026-12-09T18:00–2026-12-09T20:00/)
    await post('share', { person, shared: 'no' })
    assert.match(await page(), /<strong>not shared<\/strong>/)
    await post('delay', { delay: '5000' })
    assert.match(await page(), /Answers after 5 seconds<\/button>\s*<strong>/)
    await post('clear', {})
    let emptied = await page()
    assert.doesNotMatch(emptied, /2026-12-09T18:00|<strong>not shared/)

    assert.equal((await post('nothing', {})).status, 404)
  })

  it('runs a background job and makes it fail', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let post = (action: string, job: string) =>
      fakeApp.fetch(
        new Request(new URL(`${CONTROLS_PATH}/jobs/${action}`, 'http://127.0.0.1:44310'), {
          body: new URLSearchParams({ job }),
          method: 'POST',
        }),
      )
    assert.equal((await post('fail', 'limit-sweep')).status, 303)
    assert.match(await (await fetchPath(CONTROLS_PATH)).text(), /<strong>\(fails\)<\/strong>/)
    assert.equal((await post('run', 'limit-sweep')).status, 303)
    await post('fail', 'limit-sweep')
    assert.doesNotMatch(await (await fetchPath(CONTROLS_PATH)).text(), /\(fails\)/)

    assert.equal((await post('run', 'nothing')).status, 404)
    assert.equal((await post('nothing', 'limit-sweep')).status, 404)
  })

  it('prints its addresses on the origin it was given', () => {
    assert.deepEqual(fakeApp.addresses(), {
      app: 'http://127.0.0.1:44310/',
      controls: 'http://127.0.0.1:44310/_fake',
    })
  })
})
