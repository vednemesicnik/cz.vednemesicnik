import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { createRouter } from 'remix/router'

import { ScreenBanner } from './component.tsx'
import { renderPages } from '../../test-middleware.server.ts'

/**
 * The half of the mechanism the server owns.
 *
 * What can break here is not a function: the box has to be on the page before anything goes
 * wrong, empty, invisible and findable by the attribute the browser module looks for — and its
 * live region has to be in the accessibility tree at that same moment, because one that arrives
 * together with its text is announced unreliably. All four are properties of markup, so the
 * markup is what is rendered and read.
 */

async function markup() {
  let router = createRouter({ middleware: [renderPages()] })
  router.get('/', (context) => context.render(<ScreenBanner />))

  let response = await router.fetch(new Request('http://localhost/'))
  assert.equal(response.status, 200)

  return await response.text()
}

describe('ScreenBanner', () => {
  it('is on the page before anything is raised, empty and hidden', async () => {
    let html = await markup()

    assert.match(html, /<p[^>]*\bdata-screen-banner\b/)
    assert.match(html, /<p[^>]*\bhidden\b/)
    // Empty: whatever fills it is the browser's, and nothing is drawn before then.
    assert.match(html, /<p[^>]*data-screen-banner[^>]*><\/p>/)
  })

  it('stands the box inside a live region rather than being one', async () => {
    let html = await markup()

    let region = html.indexOf('role="alert"')
    let box = html.indexOf('data-screen-banner')

    assert.notEqual(region, -1, 'nothing on the page would announce the message')
    /* The region wraps the box. Put on the box itself it would be hidden until the moment it
       has something to say, which is the announcement browsers drop. */
    assert.ok(region < box, 'the live region is the box, so it arrives with its own text')
    assert.doesNotMatch(html, /<p[^>]*role="alert"/)
  })

  it('gives the box the tone the app draws every banner in', async () => {
    let html = await markup()

    /* The class is `bannerStyle`'s, which `Layout`'s own banner row also carries: `9g` draws
       one box for what blocks, and a second set of colours here would be a second banner. */
    assert.match(html, /--color-warn-fill/)
  })
})
