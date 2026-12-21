import * as assert from 'remix/assert'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { watchPageChangeFailures } from './page-change-failures.ts'
import { ERROR_PAGE_HEADER, isErrorPageShown, resolvePage } from './resolve-page.ts'

describe('isErrorPageShown', () => {
  let opened = { isFailureSaid: true, isNavigation: true, method: undefined }

  it('shows the error page to somebody opening a page', () => {
    assert.equal(isErrorPageShown(opened), true)
    assert.equal(isErrorPageShown({ ...opened, method: 'GET' }), true)
  })

  it('leaves a failed send to the page that says it', () => {
    assert.equal(isErrorPageShown({ ...opened, method: 'post' }), false)
  })

  it('shows the error page after a failed send nothing on the page says', () => {
    assert.equal(isErrorPageShown({ ...opened, isFailureSaid: false, method: 'post' }), true)
  })

  it('keeps the page being read when a reload in the background fails', () => {
    assert.equal(isErrorPageShown({ ...opened, isNavigation: false }), false)
  })
})

describe('resolvePage', () => {
  const ADDRESS = 'http://localhost/links'
  const KEPT = /^Error: The page change was answered with \d+\.$/
  let send = { method: 'post', navigationType: 'push' } as Parameters<typeof resolvePage>[1]
  let realDocument = globalThis.document
  let realFetch = globalThis.fetch
  let realWindow = globalThis.window

  function answerWith(status: number, headers: Record<string, string>): void {
    globalThis.fetch = async () =>
      new Response('<p>page</p>', { headers: { 'Content-Type': 'text/html', ...headers }, status })
  }

  beforeEach(() => {
    globalThis.document = { baseURI: ADDRESS } as Document
  })
  afterEach(() => {
    globalThis.document = realDocument
    globalThis.fetch = realFetch
    globalThis.window = realWindow
  })

  it("shows the app's error page of any status after a page change", async () => {
    for (let status of [403, 404, 500]) {
      answerWith(status, { [ERROR_PAGE_HEADER]: '1' })
      let page = (await resolvePage(ADDRESS, send)) as Response
      assert.equal(page.status, status)
    }
  })

  it('keeps the page on screen for a reload in the background', async () => {
    for (let status of [404, 500]) {
      answerWith(status, { [ERROR_PAGE_HEADER]: '1' })
      await assert.rejects(async () => resolvePage(ADDRESS, { method: 'get' } as typeof send), KEPT)
    }
  })

  it('keeps the page that says a send failed', async () => {
    globalThis.window = new EventTarget() as unknown as typeof globalThis.window
    let watcher = new AbortController()
    watchPageChangeFailures({ fromUrl: () => null, report() {}, signal: watcher.signal })
    try {
      for (let status of [403, 500]) {
        answerWith(status, { [ERROR_PAGE_HEADER]: '1' })
        await assert.rejects(async () => resolvePage(ADDRESS, send), KEPT)
      }
    } finally {
      watcher.abort()
    }
  })

  it("leaves every other answer to Remix's own", async () => {
    answerWith(400, {})
    assert.equal(((await resolvePage(ADDRESS, send)) as Response).status, 400)

    /* A proxy's page has neither the app's look nor its way on. */
    answerWith(502, {})
    await assert.rejects(async () => resolvePage(ADDRESS, send), /Failed to resolve frame: 502/)
  })
})
