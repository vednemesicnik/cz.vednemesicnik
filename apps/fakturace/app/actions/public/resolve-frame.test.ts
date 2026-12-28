import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { resolveFrame } from './resolve-frame.ts'

/**
 * The two halves of the status policy, and the encodings underneath it.
 *
 * Neither half is visible to the rest of the suite: every other test builds a router and
 * calls `router.fetch`, which is the server's side of a submission and knows nothing about
 * how the client runtime asked. A resolver that dropped the 400 re-render, or that posted a
 * multipart body as a query string, would leave all of them green.
 */

type Recorded = { url: string; init: RequestInit | undefined }

/** Runs `body` with `fetch` answering `response`, and hands back what it was asked for. */
async function withFetch(response: Response, body: () => Promise<unknown>): Promise<Recorded> {
  let original = globalThis.fetch
  let recorded: Recorded = { url: '', init: undefined }

  globalThis.fetch = (async (url: string, init: RequestInit | undefined) => {
    recorded = { url: String(url), init }
    return response
  }) as typeof globalThis.fetch

  try {
    await body()
  } finally {
    globalThis.fetch = original
  }

  return recorded
}

function html(status: number): Response {
  return new Response('<html lang="cs"><body>stránka</body></html>', {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
    status,
  })
}

describe('resolveFrame', () => {
  it('hands back a refusal that came as a page', async () => {
    let refusal = html(400)
    let resolved: Response | undefined

    await withFetch(refusal, async () => {
      resolved = await resolveFrame('/invoices/issued/new', {
        encType: 'application/x-www-form-urlencoded',
        formData: new FormData(),
        method: 'post',
      })
    })

    assert.equal(resolved, refusal)
    assert.equal(resolved?.status, 400)
  })

  it('refuses an answer that is not a page', async () => {
    let pdf = new Response('%PDF-1.7', {
      headers: { 'Content-Type': 'application/pdf' },
    })

    await withFetch(pdf, async () => {
      await assert.rejects(() => resolveFrame('/invoices/issued/abc/document'), /not a page/)
    })
  })

  it('reads the content type the way HTTP means it, whatever its case', async () => {
    let shouted = new Response('<html lang="cs"></html>', {
      headers: { 'Content-Type': 'TEXT/HTML; CHARSET=UTF-8' },
    })
    let resolved: Response | undefined

    await withFetch(shouted, async () => {
      resolved = await resolveFrame('/invoices/issued')
    })

    assert.equal(resolved, shouted)
  })

  it('asks for HTML, because one route answers two ways', async () => {
    let recorded = await withFetch(html(200), () => resolveFrame('/settings/preference'))

    assert.equal(new Headers(recorded.init?.headers).get('Accept'), 'text/html')
  })

  it('encodes a urlencoded submission as a query string', async () => {
    let form = new FormData()
    form.append('preference', 'theme')
    form.append('value', 'dark')

    let recorded = await withFetch(html(200), () =>
      resolveFrame('/settings/preference', {
        encType: 'application/x-www-form-urlencoded',
        formData: form,
        method: 'post',
      }),
    )

    assert.ok(recorded.init?.body instanceof URLSearchParams)
    assert.equal(recorded.init.body.get('preference'), 'theme')
    assert.equal(recorded.init.body.get('value'), 'dark')
  })

  it('leaves a multipart submission to fetch, which owns the boundary', async () => {
    let form = new FormData()
    form.append('intent', 'upload')

    let recorded = await withFetch(html(200), () =>
      resolveFrame('/settings/account/signature', {
        encType: 'multipart/form-data',
        formData: form,
        method: 'post',
      }),
    )

    assert.equal(recorded.init?.body, form)
  })

  it('sends no body for a GET form, whose values are already in the URL', async () => {
    let recorded = await withFetch(html(200), () =>
      resolveFrame('/invoices/issued?q=faktura', {
        encType: 'application/x-www-form-urlencoded',
        formData: new FormData(),
        method: 'get',
      }),
    )

    assert.equal(recorded.init?.body, undefined)
    assert.equal(recorded.init?.method, 'get')
  })
})
