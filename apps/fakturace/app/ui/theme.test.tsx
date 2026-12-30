import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { asyncContext } from 'remix/middleware/async-context'
import { createRouter } from 'remix/router'

import { loadTheme, serializeTheme } from '../middleware/theme.server.ts'
import { Document } from './document.tsx'
import type { ThemeChoice } from './theme.ts'
import { parseTheme } from './theme.ts'
import { renderPages, testThemeCookie } from '../test-middleware.server.ts'

/**
 * The theme reaches `<html>`, or it does not reach anything.
 *
 * Rendered rather than unit-tested for the reason `layout/component.test.tsx` gives: what
 * can break is not a function. `parseTheme` being correct proves nothing about whether the
 * middleware is in the stack, whether `Document` reads the key, or whether an absent choice
 * writes `data-theme=""` instead of no attribute at all — and that last one is the whole
 * third state, because an empty attribute would pin the app to light for everybody who
 * never chose.
 */

function testRouter() {
  let router = createRouter({
    middleware: [renderPages(), asyncContext(), loadTheme(testThemeCookie)],
  })

  router.get('/page', (context) => context.render(<Document title="Zkouška" />))

  return router
}

/*
 * The opening `<html>` tag alone. The token sheet inlined into every page contains the
 * `[data-theme="light"]` and `[data-theme="dark"]` rules themselves, so asking whether the
 * *document* mentions `data-theme` answers yes whatever the cookie said.
 */
async function htmlTagWith(cookie: string | undefined): Promise<string> {
  let response = await testRouter().fetch(
    new Request('http://localhost/page', {
      headers: cookie === undefined ? {} : { Cookie: cookie },
    }),
  )

  let opening = /<html[^>]*>/.exec(await response.text())
  assert.ok(opening, 'the page rendered without an <html> element')

  return opening[0]
}

/** The `Cookie` header a browser would send back after the switch stored `choice`. */
async function cookieHeaderFor(choice: ThemeChoice): Promise<string> {
  let setCookie = await serializeTheme(testThemeCookie, choice)

  return setCookie.slice(0, setCookie.indexOf(';'))
}

describe('the theme on the document', () => {
  it('writes no attribute when nobody has chosen', async () => {
    let tag = await htmlTagWith(undefined)

    assert.doesNotMatch(tag, /data-theme/)
    assert.match(tag, /lang="cs"/)
  })

  /*
   * The cookie header is built from what the switch actually sends rather than written by
   * hand, so this is the real round trip: the value is base64 on the wire, and a test that
   * spelled `fakturace_theme=dark` would be asserting against a cookie the app never sets.
   */
  it('stamps the choice that was stored', async () => {
    assert.match(await htmlTagWith(await cookieHeaderFor('dark')), /data-theme="dark"/)
    assert.match(await htmlTagWith(await cookieHeaderFor('light')), /data-theme="light"/)
  })

  /*
   * The cookie is `httpOnly`, which stops a script reading it and nothing else — devtools
   * and a proxy can both put anything in it. An unrecognised value has to read as "no
   * choice" rather than reach the attribute.
   */
  it('ignores a value it did not store', async () => {
    assert.doesNotMatch(await htmlTagWith('fakturace_theme=purple'), /data-theme/)
    assert.doesNotMatch(await htmlTagWith('fakturace_theme='), /data-theme/)
  })
})

describe('what the switch sends back', () => {
  it('stores a choice for a year, on every path', async () => {
    let header = await serializeTheme(testThemeCookie, 'dark')

    assert.match(header, /^fakturace_theme=/)
    assert.equal(await testThemeCookie.parse(await cookieHeaderFor('dark')), 'dark')
    assert.match(header, /Path=\//)
    assert.match(header, /Max-Age=31536000/)
    assert.match(header, /HttpOnly/)
    assert.match(header, /SameSite=Lax/)
  })

  /*
   * "Podle systému" is the absence of a cookie, not a third stored value — so choosing it
   * has to expire what is there. A cookie reading `system` would leave every later reader
   * needing to translate it back into "write no attribute".
   */
  it('forgets the choice rather than storing a third one', async () => {
    let header = await serializeTheme(testThemeCookie, undefined)

    assert.match(header, /Max-Age=0/)
    assert.doesNotMatch(header, /system/)
  })
})

describe('parsing what the browser sent', () => {
  it('accepts only the two values it writes', () => {
    assert.equal(parseTheme('light'), 'light')
    assert.equal(parseTheme('dark'), 'dark')
    assert.equal(parseTheme('system'), undefined)
    assert.equal(parseTheme('DARK'), undefined)
    assert.equal(parseTheme(null), undefined)
    assert.equal(parseTheme(undefined), undefined)
  })
})
