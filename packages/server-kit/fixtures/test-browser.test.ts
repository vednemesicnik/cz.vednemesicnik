import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { createFakeGoogle } from '../sign-in/fake-google.server.ts'
import { createTestBrowser, textOf } from './test-browser.ts'

const ORIGIN = 'http://127.0.0.1:44999'

/** A router that answers every request with `answer` and keeps what it was sent. */
function routerOf(answer: (request: Request) => Response = () => new Response('ok')) {
  let requests: Request[] = []
  return {
    async fetch(request: Request): Promise<Response> {
      requests.push(request)
      return answer(request)
    },
    requests,
  }
}

function settingCookies(...lines: string[]): Response {
  let headers = new Headers()
  for (let line of lines) headers.append('Set-Cookie', line)
  return new Response(null, { headers })
}

describe('createTestBrowser', () => {
  it('keeps the cookies an answer sets and sends them back', async () => {
    let router = routerOf(() => settingCookies('a=1; Path=/; HttpOnly', 'b=2'))
    let browser = createTestBrowser({ fetch: router.fetch, origin: ORIGIN })

    await browser.get('/')
    await browser.get('/next')

    assert.equal(router.requests[0]?.headers.get('Cookie'), null)
    assert.equal(router.requests[1]?.headers.get('Cookie'), 'a=1; b=2')
    assert.equal(browser.cookie('a'), '1')
  })

  it('forgets a cookie set empty or with Max-Age=0', async () => {
    let browser = createTestBrowser({
      fetch: async () => settingCookies('a=; Path=/', 'b=2; Max-Age=0'),
      origin: ORIGIN,
    })
    browser.keepCookie('a=1')
    browser.keepCookie('b=1')

    await browser.get('/')

    assert.equal(browser.cookie('a'), undefined)
    assert.equal(browser.cookie('b'), undefined)
  })

  it('follows no redirect', async () => {
    let router = routerOf(() => new Response(null, { headers: { Location: '/x' }, status: 303 }))
    let browser = createTestBrowser({ fetch: router.fetch, origin: ORIGIN })

    let response = await browser.get('/')

    assert.equal(response.status, 303)
    assert.equal(router.requests.length, 1)
  })

  it('posts a form from the app’s origin, a listed field repeated', async () => {
    let router = routerOf()
    let browser = createTestBrowser({ fetch: router.fetch, origin: ORIGIN })

    await browser.post('/send', { name: 'Marie', pick: ['a', 'b'] })
    await browser.post('/send', new URLSearchParams([['x', '1']]), 'https://external.test', {
      Referer: `${ORIGIN}/form`,
    })

    let [own, foreign] = router.requests
    assert.equal(own?.method, 'POST')
    assert.equal(own?.url, `${ORIGIN}/send`)
    assert.equal(own?.headers.get('Origin'), ORIGIN)
    assert.equal(await own?.text(), 'name=Marie&pick=a&pick=b')
    assert.equal(foreign?.headers.get('Origin'), 'https://external.test')
    assert.equal(foreign?.headers.get('Referer'), `${ORIGIN}/form`)
  })

  it('sends its own headers with every request', async () => {
    let router = routerOf()
    let browser = createTestBrowser({
      fetch: router.fetch,
      headers: { 'X-Forwarded-For': '192.0.2.1' },
      origin: ORIGIN,
    })

    await browser.get('/')
    await browser.request('/bytes', {
      body: new Uint8Array([1]),
      headers: { 'Content-Type': 'image/jpeg' },
      method: 'POST',
    })

    for (let request of router.requests) {
      assert.equal(request.headers.get('X-Forwarded-For'), '192.0.2.1')
    }
    assert.equal(router.requests[1]?.headers.get('Content-Type'), 'image/jpeg')
  })

  it('reads the CSRF token of a page', async () => {
    let browser = createTestBrowser({
      fetch: async () => new Response('<input name="_csrf" type="hidden" value="t0ken">'),
      origin: ORIGIN,
    })

    assert.equal(await browser.csrfToken('/settings'), 't0ken')
  })

  it('puts back the cookies of a snapshot', () => {
    let browser = createTestBrowser({ fetch: routerOf().fetch, origin: ORIGIN })
    browser.keepCookie('a=1')
    let saved = browser.snapshot()

    browser.keepCookie('a=2')
    browser.forgetCookie('a')
    browser.restore(saved)

    assert.equal(browser.cookie('a'), '1')
  })

  it('signs in through the sign-in page, Google’s start and the return', async () => {
    let google = createFakeGoogle(new Error('nobody'))
    let answered: string[] = []
    let router = routerOf((request) => {
      let url = new URL(request.url)
      if (url.pathname === '/auth/google') {
        return new Response(null, {
          headers: { Location: `/auth/google/callback${url.search}` },
          status: 302,
        })
      }
      return new Response(url.pathname)
    })
    let browser = createTestBrowser({
      fetch: router.fetch,
      origin: ORIGIN,
      signIn: {
        google: {
          answerAs(account) {
            answered.push(account instanceof Error ? account.message : account.email)
            google.answerAs(account)
          },
        },
        page: '/sign-in',
        start: '/auth/google',
      },
    })

    let response = await browser.signIn(
      { email: 'marie@vednemesicnik.test', hostedDomain: 'vednemesicnik.test', name: 'Marie' },
      '/settings',
    )
    await browser.signIn()

    assert.equal(await response.text(), '/auth/google/callback')
    assert.deepEqual(answered, ['marie@vednemesicnik.test'])
    assert.deepEqual(
      router.requests.map((request) => request.url.replace(ORIGIN, '')),
      [
        '/sign-in',
        '/auth/google?redirectTo=%2Fsettings',
        '/auth/google/callback?redirectTo=%2Fsettings',
        '/sign-in',
        '/auth/google',
        '/auth/google/callback',
      ],
    )
  })

  it('refuses to sign in without the routes', async () => {
    let browser = createTestBrowser({ fetch: routerOf().fetch, origin: ORIGIN })

    await assert.rejects(browser.signIn(), /no sign-in routes/)
  })
})

describe('textOf', () => {
  it('reads non-breaking spaces as plain ones and an EmailAddress whole', async () => {
    let page = new Response(
      '<p>S\u00a0účtem jana<wbr><span class="at">@vednemesicnik.test</span></p>',
    )

    assert.equal(await textOf(page), '<p>S účtem jana@vednemesicnik.test</span></p>')
  })
})
