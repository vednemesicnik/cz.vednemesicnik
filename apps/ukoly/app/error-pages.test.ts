import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { PAGE_REQUEST, readErrorPage } from '@vednemesicnik/server-kit/fixtures/error-page.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from './routes.ts'
import { createUkoly, type Ukoly } from './ukoly.server.ts'

const OVERVIEW = { href: '/', label: 'Na přehled' }

let app: Ukoly

function ask(path: string, init: RequestInit) {
  return app.fetch(new Request(new URL(path, 'http://127.0.0.1:44510'), init))
}

describe('the error pages of Úkoly', () => {
  before(async () => {
    app = await createUkoly({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
  })
  after(() => app.close())

  it('draws an address the app does not know', async () => {
    let page = await readErrorPage(ask('/nothing-here', { headers: PAGE_REQUEST }))
    assert.equal(page.status, 404)
    assert.equal(page.title, 'Stránka nenalezena · Úkoly')
    assert.deepEqual(page.links, [OVERVIEW])
  })

  it('draws a form sent to an address that takes none', async () => {
    let page = await readErrorPage(
      ask(routes.home.href(), { headers: PAGE_REQUEST, method: 'POST' }),
    )
    assert.equal(page.status, 405)
    assert.deepEqual(page.links, [OVERVIEW])
  })

  it('leaves a script the bare answer', async () => {
    let response = await ask('/nothing-here', { headers: { Accept: '*/*' } })
    assert.equal(response.status, 404)
    assert.match(response.headers.get('Content-Type') ?? '', /^text\/plain/)
  })
})
