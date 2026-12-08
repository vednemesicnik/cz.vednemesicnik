import * as assert from 'remix/assert'
import { createRouter } from 'remix/router'
import { describe, it } from 'remix/test'

import { serveFavicons } from './serve-favicons.server.ts'

describe('serveFavicons', () => {
  let router = createRouter({
    middleware: [serveFavicons(), () => new Response('The page', { status: 200 })],
  })

  it('serves both favicons at the root', async () => {
    let svg = await router.fetch('http://localhost/favicon.svg')
    let ico = await router.fetch('http://localhost/favicon.ico')

    assert.equal(svg.status, 200)
    assert.match(svg.headers.get('Content-Type') ?? '', /^image\/svg\+xml/)
    assert.equal(ico.status, 200)
  })

  it('passes every other path on', async () => {
    let response = await router.fetch('http://localhost/')

    assert.equal(await response.text(), 'The page')
  })
})
