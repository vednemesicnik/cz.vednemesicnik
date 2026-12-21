import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { PAGE_REQUEST, readErrorPage } from '@vednemesicnik/server-kit/fixtures/error-page.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from './routes.ts'
import { MARIE, startTestApp, type TestApp } from './test-app.server.ts'

const OVERVIEW = { href: '/', label: 'Na přehled' }

let testApp: TestApp

describe('the error pages of Portál', () => {
  before(async () => {
    testApp = await startTestApp('error-pages')
  })
  after(() => testApp.close())

  it('draws an address the app does not know, for somebody signed out', async () => {
    let page = await readErrorPage(testApp.browser().get('/nothing-here', PAGE_REQUEST))
    assert.equal(page.status, 404)
    assert.equal(page.title, 'Stránka nenalezena · Portál')
    assert.deepEqual(page.links, [OVERVIEW])
  })

  it('draws an address only a form is sent to, opened as a page', async () => {
    let path = routes.signOut.href()
    let answer = await testApp.browser().get(path, PAGE_REQUEST)
    assert.match(answer.headers.get('Allow') ?? '', /POST/)
    let page = await readErrorPage(answer)
    assert.equal(page.status, 405)
    assert.equal(page.title, 'Stránka nenalezena · Portál')
    assert.deepEqual(page.links, [OVERVIEW])
  })

  it('draws a link that is not there, and a form that was refused', async () => {
    let marie = testApp.browser()
    await marie.signIn(MARIE)
    let missing = routes.links.edit.href({ id: newRowId() })
    let page = await readErrorPage(marie.get(missing, PAGE_REQUEST))
    assert.equal(page.status, 404)
    assert.equal(page.title, 'Stránka nenalezena · Portál')

    let refused = await readErrorPage(
      marie.request(routes.links.create.href(), {
        body: new URLSearchParams({ _csrf: 'stale' }),
        headers: PAGE_REQUEST,
        method: 'POST',
      }),
    )
    assert.equal(refused.status, 403)
    assert.equal(refused.title, 'Akce se neprovedla · Portál')
    assert.deepEqual(refused.links, [OVERVIEW])
  })

  it('leaves a script and another app the bare answer', async () => {
    let browser = testApp.browser()
    for (let path of ['/nothing-here', '/assets/app/nothing.ts']) {
      let response = await browser.get(path, { Accept: '*/*' })
      assert.equal(response.status, 404, path)
      assert.match(response.headers.get('Content-Type') ?? '', /^text\/plain/, path)
    }
  })

  it('draws an error of its own once the database is gone', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let broken = await startTestApp('error-pages-broken')
    let browser = broken.browser()
    await browser.signIn(MARIE)
    await broken.close()

    let page = await readErrorPage(browser.get(routes.links.index.href(), PAGE_REQUEST))
    assert.equal(page.status, 500)
    assert.equal(page.title, 'Stránku se nepodařilo načíst · Portál')
    assert.deepEqual(page.links, [{ href: '', label: 'Zkusit znovu' }, OVERVIEW])
    assert.equal((await browser.get(routes.links.index.href())).headers.has('X-Error-Page'), false)
  })
})
