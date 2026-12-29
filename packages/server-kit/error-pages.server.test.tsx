import { compression } from 'remix/middleware/compression'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { ERROR_PAGE_HEADER } from '@vednemesicnik/ui/public/resolve-page.ts'

import * as assert from './assert.ts'
import { answerWithErrorPages } from './error-pages.server.tsx'

const ADDRESS = 'http://localhost/gone'
const ASSETS = {
  scriptEntry: { href: '/assets/entry.js', importMap: { imports: {} }, preloads: [] },
  stylesheetHref: '/assets/styles.css',
}
const PERSON = { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }

/** An app that answers every request as given, and what it reported and logged. */
function appAnswering(answer: (request: Request) => Promise<Response>) {
  let reported: unknown[] = []
  let fetch = answerWithErrorPages({
    answer,
    appName: 'Portál',
    assets: ASSETS,
    reportError: (error, area) => reported.push([error, area]),
    wayOn: ({ status, url }) => ({ link: { href: '/', label: `${status} ${url.pathname}` } }),
  })
  return { fetch, reported }
}

describe('answerWithErrorPages', () => {
  for (let status of [403, 404, 405]) {
    it(`draws a bare ${status} for a person`, async () => {
      let { fetch, reported } = appAnswering(async () => new Response('Refused', { status }))
      let response = await fetch(new Request(ADDRESS, { headers: PERSON }))

      assert.equal(response.status, status)
      assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8')
      assert.equal(response.headers.get('Cache-Control'), 'no-store')
      let html = await response.text()
      assert.match(html, new RegExp(`>${status} /gone</a>`))
      assert.equal(html.match(/<!doctype html>/gi)?.length, 1)
      assert.deepEqual(reported, [])
    })
  }

  it("draws the page for the browser runtime's own request", async () => {
    let { fetch } = appAnswering(async () => new Response('Not Found', { status: 404 }))
    let headers = { Accept: 'text/html', 'X-Remix-Frame': 'true' }
    let response = await fetch(new Request(ADDRESS, { headers }))
    assert.match(await response.text(), />404 \/gone<\/a>/)
  })

  it('sends the referrer policy with every page, a stricter one kept', async () => {
    let refusal = new Response('Not Found', {
      headers: { 'Referrer-Policy': 'no-referrer' },
      status: 404,
    })
    let request = new Request(ADDRESS, { headers: PERSON })
    let plain = await appAnswering(async () => new Response('Not Found', { status: 404 })).fetch(
      request,
    )
    let strict = await appAnswering(async () => refusal).fetch(request)

    let thrown = await appAnswering(async () => {
      throw new Error('The router broke.')
    }).fetch(request)

    assert.equal(plain.headers.get('Referrer-Policy'), 'same-origin')
    assert.equal(thrown.headers.get('Referrer-Policy'), 'same-origin')
    assert.equal(strict.headers.get('Referrer-Policy'), 'no-referrer')
  })

  it('leaves a script and another app the bare answer', async () => {
    let { fetch } = appAnswering(async () => new Response('Not Found', { status: 404 }))
    let asked: HeadersInit[] = [{}, { Accept: '*/*' }, { Accept: 'application/json' }]
    for (let headers of asked) {
      let response = await fetch(new Request(ADDRESS, { headers }))
      assert.equal(response.status, 404)
      assert.equal(await response.text(), 'Not Found')
    }
  })

  it('passes through what a route drew or answered itself', async () => {
    let drawn = new Response('<p>Odkaz už neplatí</p>', {
      headers: { 'Content-Type': 'text/html' },
      status: 404,
    })
    let json = Response.json({ error: 'expired' }, { status: 403 })
    let conflict = new Response('Conflict', { status: 409 })
    let found = new Response('User-agent: *', { status: 200 })
    for (let answer of [drawn, json, conflict, found]) {
      let { fetch } = appAnswering(async () => answer)
      assert.equal(await fetch(new Request(ADDRESS, { headers: PERSON })), answer)
    }
  })

  it("keeps the bare answer's headers but not its body's", async () => {
    let { fetch } = appAnswering(async () => {
      let headers = new Headers({
        Allow: 'POST',
        'Content-Length': '7',
        'Content-Security-Policy': "default-src 'self'",
        'X-Robots-Tag': 'noindex',
      })
      headers.append('Set-Cookie', 'one=1')
      headers.append('Set-Cookie', 'two=2')
      return new Response('Refused', { headers, status: 405 })
    })
    let { headers } = await fetch(new Request(ADDRESS, { headers: PERSON }))
    assert.equal(headers.get('Allow'), 'POST')
    assert.equal(headers.get('X-Robots-Tag'), 'noindex')
    assert.equal(headers.get('Content-Security-Policy'), "default-src 'self'")
    assert.deepEqual(headers.getSetCookie(), ['one=1', 'two=2'])
    assert.equal(headers.get('Content-Length'), null)
  })

  it('answers HEAD without a body', async () => {
    let { fetch } = appAnswering(async () => new Response(null, { status: 404 }))
    let bare = await fetch(new Request(ADDRESS, { headers: PERSON, method: 'HEAD' }))
    assert.equal(await bare.text(), '')

    let app = appAnswering(async () => new Response('Not Found', { status: 404 }))
    let response = await app.fetch(new Request(ADDRESS, { headers: PERSON, method: 'HEAD' }))
    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8')
    assert.equal(await response.text(), '')
  })

  it('says that a form was sent', async () => {
    let { fetch } = appAnswering(async () => new Response('Forbidden', { status: 403 }))
    let response = await fetch(new Request(ADDRESS, { headers: PERSON, method: 'POST' }))
    assert.match(await response.text(), /<h1[^>]*>Akce se neprovedla</)
  })

  it('puts the sentence of a rule that refused a form on the page, as text', async () => {
    let sentence = 'Příjemce „<b>Kolektiv</b>“ nemá e-mailovou adresu.'
    let { fetch, reported } = appAnswering(async () => new Response(sentence, { status: 422 }))
    let response = await fetch(new Request(ADDRESS, { headers: PERSON, method: 'POST' }))

    assert.equal(response.status, 422)
    let html = await response.text()
    assert.match(html, /<h1[^>]*>Akce se neprovedla</)
    assert.match(html, /„&lt;b&gt;Kolektiv&lt;\/b&gt;“ nemá e-mailovou adresu\./)
    assert.deepEqual(reported, [])
  })

  it('reads the sentence of a refused rule that the app compressed for the browser', async () => {
    let router = createRouter({ middleware: [compression()] })
    router.post('/gone', () => new Response('Už je zaplacená.', { status: 422 }))
    let { fetch } = appAnswering((request) => router.fetch(request))
    let headers = { ...PERSON, 'Accept-Encoding': 'gzip, br' }
    let response = await fetch(new Request(ADDRESS, { headers, method: 'POST' }))

    assert.equal(response.headers.has('Content-Encoding'), false)
    assert.match(await response.text(), />Už je zaplacená\.</)
  })

  it('leaves the sentence of a refused rule to a script and to an opened address', async () => {
    let { fetch } = appAnswering(async () => new Response('Už je zaplacená.', { status: 422 }))
    for (let request of [
      new Request(ADDRESS, { method: 'POST' }),
      new Request(ADDRESS, { headers: PERSON }),
    ]) {
      let response = await fetch(request)
      assert.equal(response.status, 422)
      assert.equal(await response.text(), 'Už je zaplacená.')
    }
  })

  it('logs and reports an error, and draws the 500 the runtime knows as ours', async (testContext) => {
    let logged: unknown[] = []
    testContext.mock.method(console, 'error', (error: unknown) => logged.push(error))
    let error = new Error('The database is closed.')
    let { fetch, reported } = appAnswering(() => Promise.reject(error))

    let response = await fetch(new Request(ADDRESS, { headers: PERSON }))
    assert.equal(response.status, 500)
    assert.equal(response.headers.has(ERROR_PAGE_HEADER), true)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.match(await response.text(), /<h1[^>]*>Stránku se nepodařilo načíst</)

    let bare = await fetch(new Request(ADDRESS))
    assert.equal(bare.status, 500)
    assert.equal(await bare.text(), 'Internal Server Error')

    assert.deepEqual(logged, [error, error])
    assert.deepEqual(reported, [
      [error, 'request'],
      [error, 'request'],
    ])
  })

  it('reports nothing for a request the browser gave up on', async (testContext) => {
    let logged: unknown[] = []
    testContext.mock.method(console, 'error', (error: unknown) => logged.push(error))
    let { fetch, reported } = appAnswering((request) => Promise.reject(request.signal.reason))

    let request = new Request(ADDRESS, { headers: PERSON, signal: AbortSignal.abort() })
    assert.equal((await fetch(request)).status, 500)
    assert.deepEqual(logged, [])
    assert.deepEqual(reported, [])
  })

  it('falls back to the bare answer when the page cannot be drawn', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let failure = new Error('The page broke.')
    let reported: unknown[] = []
    let fetch = answerWithErrorPages({
      answer: async () => new Response('Not Found', { status: 404 }),
      appName: 'Portál',
      assets: ASSETS,
      reportError: (error) => reported.push(error),
      wayOn() {
        throw failure
      },
    })

    let response = await fetch(new Request(ADDRESS, { headers: PERSON }))
    assert.equal(response.status, 404)
    assert.equal(await response.text(), 'Not Found')
    assert.deepEqual(reported, [failure])
  })
})
