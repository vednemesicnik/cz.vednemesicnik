import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'remix/test'
import { fileURLToPath } from 'node:url'
import { createCookie } from 'remix/cookie'
import { asyncContext } from 'remix/middleware/async-context'
import { csrf } from 'remix/middleware/csrf'
import { formData } from 'remix/middleware/form-data'
import { session } from 'remix/middleware/session'
import { createMemorySessionStorage } from 'remix/session-storage/memory'
import { createRouter } from 'remix/router'

import { CsrfField } from './csrf-field.tsx'
import { renderPages } from '../test-middleware.server.ts'

/**
 * Two things are being held here, and only the second is about this file's own code.
 *
 * The first is that the middleware stack in `app/router.ts` is wired in an order that
 * works: `csrf()` reads the submitted token out of the parsed form body, so `formData()`
 * has to have run, and it reads the expected one out of the session, so `session()` has
 * to have run too. Get either wrong and every POST in the app returns 403 — which is
 * loud, but only once somebody clicks something, and only if they are logged in.
 *
 * The second is the one that will actually catch something one day: a form added later
 * that forgets the field. Nothing about writing `<form method="post">` reminds you, and
 * the failure arrives as a 403 on a page nobody opened during review.
 */

function Page() {
  return () => (
    <form action="/save" method="post">
      <CsrfField />
      <button type="submit">Uložit</button>
    </form>
  )
}

/** The app's own stack, minus the parts a token has nothing to do with. */
function testRouter() {
  let router = createRouter({
    middleware: [
      renderPages(),
      formData(),
      session(createCookie('probe', { secrets: ['probe-secret'] }), createMemorySessionStorage()),
      asyncContext(),
      csrf(),
    ],
  })

  router.get('/form', (context) => context.render(<Page />))
  router.post('/save', () => new Response('saved'))

  return router
}

/** The rendered form, plus the session cookie the token was minted into. */
async function loadForm(router: ReturnType<typeof testRouter>) {
  let response = await router.fetch(new Request('http://localhost/form'))
  let html = await response.text()

  return {
    cookie: response.headers.get('Set-Cookie')!.split(';')[0]!,
    token: /name="_csrf"[^>]*value="([^"]+)"/.exec(html)?.[1] ?? null,
  }
}

describe('the CSRF field', () => {
  it('renders a token the middleware minted for this session', async () => {
    let { token } = await loadForm(testRouter())

    assert.ok(token !== null, 'the form carries a hidden _csrf field')
    assert.match(token, /^[0-9a-f]{32,}$/)
  })

  it('lets a submission carrying the token through', async () => {
    let router = testRouter()
    let { cookie, token } = await loadForm(router)

    let response = await router.fetch(
      new Request('http://localhost/save', {
        body: new URLSearchParams({ _csrf: token! }),
        headers: { Cookie: cookie },
        method: 'POST',
      }),
    )

    assert.equal(response.status, 200)
  })

  /*
   * The whole point. A page on another origin can make the browser post here, and until
   * now nothing but the cookie's `SameSite=Lax` stood in the way.
   */
  it('refuses a submission with no token', async () => {
    let router = testRouter()
    let { cookie } = await loadForm(router)

    let response = await router.fetch(
      new Request('http://localhost/save', {
        body: new URLSearchParams({}),
        headers: { Cookie: cookie },
        method: 'POST',
      }),
    )

    assert.equal(response.status, 403)
  })

  it('refuses a submission carrying a token minted for another session', async () => {
    let router = testRouter()
    let { cookie } = await loadForm(router)
    let { token: other } = await loadForm(testRouter())

    let response = await router.fetch(
      new Request('http://localhost/save', {
        body: new URLSearchParams({ _csrf: other! }),
        headers: { Cookie: cookie },
        method: 'POST',
      }),
    )

    assert.equal(response.status, 403)
  })
})

const APP_DIRECTORY = fileURLToPath(new URL('..', import.meta.url))

function pages(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    let path = join(directory, entry.name)

    if (entry.isDirectory()) return pages(path)
    return entry.isFile() && path.endsWith('.tsx') && !path.includes('csrf-field') ? [path] : []
  })
}

describe('every form that posts', () => {
  /*
   * Counted rather than parsed. Knowing which `<CsrfField />` sits inside which `<form>`
   * would mean understanding the JSX, and the cheap version catches the case that
   * actually happens — a form added without one — while never failing on a form that has
   * it. A GET form is left out because the middleware treats GET as safe.
   */
  it('carries a field, in every page in the app', () => {
    let offenders: string[] = []

    for (let path of pages(APP_DIRECTORY)) {
      let source = readFileSync(path, 'utf8')
      let posts = [...source.matchAll(/<form\b[^>]*>/gs)].filter((match) =>
        /method="post"/.test(match[0]),
      ).length

      if (posts === 0) continue

      let fields = [...source.matchAll(/<CsrfField\s*\/>/g)].length

      if (fields < posts) {
        offenders.push(`${path.slice(APP_DIRECTORY.length)}: ${posts} forms, ${fields} fields`)
      }
    }

    assert.deepEqual(offenders, [])
  })
})
