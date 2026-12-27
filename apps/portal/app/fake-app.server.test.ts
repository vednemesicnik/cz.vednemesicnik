import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createTestBrowser, textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { after, before, describe, it } from 'remix/test'

import { CONTROLS_PATH, createFakeApp, type FakeApp } from './fake-app.server.ts'
import { routes } from './routes.ts'
import { FREE_TASKS_TITLE, MY_TASKS_TITLE, REQUESTS_TITLE } from './sources/source-words.ts'

let fakeApp: FakeApp

function fetchPath(path: string) {
  return fakeApp.fetch(new Request(new URL(path, 'http://127.0.0.1:44410')))
}

describe('the fake app', () => {
  before(async () => {
    fakeApp = await createFakeApp({
      APP_ORIGIN: 'http://127.0.0.1:44410',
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
    assert.match(await response.text(), /Portál on fakes/)
  })

  it('has nothing under its controls but the page itself', async () => {
    let response = await fetchPath(`${CONTROLS_PATH}/anything`)

    assert.equal(response.status, 404)
  })

  it('passes every other path to the app', async () => {
    let response = await fetchPath('/sign-in')

    assert.equal(response.status, 200)
    assert.match(await response.text(), /<title>Přihlášení · Portál<\/title>/)
  })

  it('prints its addresses on the origin it was given', () => {
    assert.deepEqual(fakeApp.addresses(), {
      app: 'http://127.0.0.1:44410/',
      controls: 'http://127.0.0.1:44410/_fake',
    })
  })
})

describe('the fake app pointed at a running Publikace', () => {
  it('asks that app for its card, and says so on the controls', async () => {
    let asked: string[] = []
    let fake = await createFakeApp(
      {
        APP_ORIGIN: 'http://127.0.0.1:44410',
        NODE_ENV: 'test',
        SOURCE_URL_PUBLIKACE: 'http://127.0.0.1:44110',
      },
      {
        async fetch(input) {
          asked.push(input instanceof Request ? input.url : String(input))
          return Response.json({
            cards: [
              {
                count: 2,
                href: 'http://127.0.0.1:44110/issues/VDM_2026_6',
                kind: 'issue-progress',
                total: 5,
              },
            ],
          })
        },
      },
    )
    try {
      let browser = createTestBrowser({
        fetch: (request) => fake.fetch(request),
        origin: 'http://127.0.0.1:44410',
        /* The fake Google comes back as the administrator until the controls say otherwise. */
        signIn: {
          google: { answerAs() {} },
          page: routes.signIn.href(),
          start: routes.google.start.href(),
        },
      })
      await browser.signIn()
      let page = await textOf(browser.get(routes.home.href()))

      assert.deepEqual(asked, ['http://127.0.0.1:44110/api/v1/portal/waiting'])
      assert.match(page, /2 z 5/)
      assert.match(
        await textOf(fake.fetch(new Request('http://127.0.0.1:44410/_fake'))),
        /Answered by the app at <code>http:\/\/127\.0\.0\.1:44110<\/code>/,
      )
    } finally {
      await fake.close()
    }
  })
})

describe('the fake app pointed at a running Žádosti', () => {
  it('asks that app for its card instead of the fake one', async () => {
    let asked: string[] = []
    let fake = await createFakeApp(
      {
        APP_ORIGIN: 'http://127.0.0.1:44410',
        NODE_ENV: 'test',
        SOURCE_URL_ZADOSTI: 'http://127.0.0.1:44210',
      },
      {
        async fetch(input) {
          asked.push(input instanceof Request ? input.url : String(input))
          return Response.json({
            cards: [{ count: 7, href: 'http://127.0.0.1:44210/requests', kind: 'requests' }],
          })
        },
      },
    )
    try {
      let browser = createTestBrowser({
        fetch: (request) => fake.fetch(request),
        origin: 'http://127.0.0.1:44410',
        signIn: {
          google: { answerAs() {} },
          page: routes.signIn.href(),
          start: routes.google.start.href(),
        },
      })
      await browser.signIn()
      let page = await textOf(browser.get(routes.home.href()))

      assert.deepEqual(asked, ['http://127.0.0.1:44210/api/v1/portal/waiting'])
      assert.match(page, new RegExp(`7.*${REQUESTS_TITLE}`, 's'))
      assert.match(page, /href="http:\/\/127\.0\.0\.1:44210\/requests"/)
    } finally {
      await fake.close()
    }
  })
})

describe('the fake app pointed at a running Úkoly', () => {
  it('asks that app for both its cards instead of the fake ones', async () => {
    let asked: string[] = []
    let fake = await createFakeApp(
      {
        APP_ORIGIN: 'http://127.0.0.1:44410',
        NODE_ENV: 'test',
        SOURCE_URL_UKOLY: 'http://127.0.0.1:44510',
      },
      {
        async fetch(input) {
          asked.push(input instanceof Request ? input.url : String(input))
          return Response.json({
            cards: [
              { count: 4, href: 'http://127.0.0.1:44510/my', kind: 'my-tasks' },
              { count: 11, href: 'http://127.0.0.1:44510/', kind: 'free-tasks' },
            ],
          })
        },
      },
    )
    try {
      let browser = createTestBrowser({
        fetch: (request) => fake.fetch(request),
        origin: 'http://127.0.0.1:44410',
        signIn: {
          google: { answerAs() {} },
          page: routes.signIn.href(),
          start: routes.google.start.href(),
        },
      })
      await browser.signIn()
      let page = await textOf(browser.get(routes.home.href()))

      assert.deepEqual(asked, ['http://127.0.0.1:44510/api/v1/portal/waiting'])
      assert.match(page, new RegExp(`>4</span>[^→]*${MY_TASKS_TITLE}`))
      assert.match(page, new RegExp(`>11</span>[^→]*${FREE_TASKS_TITLE}`))
      assert.match(page, /href="http:\/\/127\.0\.0\.1:44510\/my"/)
    } finally {
      await fake.close()
    }
  })
})
