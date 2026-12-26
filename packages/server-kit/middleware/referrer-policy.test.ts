import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { referrerPolicy } from './referrer-policy.ts'

/** The answer of a router under the middleware whose only handler answers `response`. */
function answered(response: Response): Promise<Response> {
  let router = createRouter({ middleware: [referrerPolicy(), () => response] })
  return router.fetch('http://localhost/any')
}

describe('referrerPolicy', () => {
  it('adds the header to a page and leaves the rest of the answer as it was', async () => {
    let headers = new Headers({ 'Content-Type': 'text/html' })
    headers.append('Set-Cookie', 'first=1')
    headers.append('Set-Cookie', 'second=2')
    let response = await answered(new Response('The page', { headers, status: 400 }))

    assert.equal(response.headers.get('Referrer-Policy'), 'same-origin')
    assert.equal(response.status, 400)
    assert.equal(response.headers.get('Content-Type'), 'text/html')
    assert.deepEqual(response.headers.getSetCookie(), ['first=1', 'second=2'])
    assert.equal(await response.text(), 'The page')
  })

  it('adds it to a redirect, whose own headers cannot be written to', async () => {
    let response = await answered(Response.redirect('http://localhost/elsewhere', 303))

    assert.equal(response.headers.get('Referrer-Policy'), 'same-origin')
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), 'http://localhost/elsewhere')
  })

  it('adds it to the 404 of a path nobody has', async () => {
    let response = await createRouter({ middleware: [referrerPolicy()] }).fetch('http://localhost/')

    assert.equal(response.status, 404)
    assert.equal(response.headers.get('Referrer-Policy'), 'same-origin')
  })

  it('keeps the stricter one an answer sets itself', async () => {
    let response = await answered(
      new Response('', { headers: { 'Referrer-Policy': 'no-referrer' } }),
    )

    assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer')
  })
})
