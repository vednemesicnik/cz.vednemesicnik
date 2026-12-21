import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { PAGE_REQUEST, readErrorPage } from '@vednemesicnik/server-kit/fixtures/error-page.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from './routes.ts'
import { createTestApp, type TestApp } from './test-app.server.ts'

const EDITOR = 'marie@vednemesicnik.test'
const FRONT = { href: '/', label: 'Do Publikace' }

let app: TestApp

describe('the error pages of Publikace', () => {
  beforeEach(async () => {
    app = await createTestApp()
  })
  afterEach(() => app.close())

  it('tells an author what to do at an address the app does not know', async () => {
    let page = await readErrorPage(app.browser().get('/nothing-here', PAGE_REQUEST))
    assert.equal(page.status, 404)
    assert.equal(page.title, 'Stránka nenalezena · Publikace')
    assert.deepEqual(page.links, [FRONT])
    assert.match(page.text, /Nemáte účet na doméně spolku\?/)
  })

  it('never leads from a shared link’s address to the sign-in', async () => {
    let page = await readErrorPage(app.browser().get('/l/FakeLinkKey1/artcle', PAGE_REQUEST))
    assert.equal(page.status, 404)
    assert.deepEqual(page.links, [])
    assert.match(page.text, /Otevřete znovu odkaz, který jste dostali\./)
  })

  it('draws an issue that is not there, and a form that was refused', async () => {
    let browser = app.browser()
    await browser.signInAs(EDITOR)
    let page = await readErrorPage(
      browser.get(routes.issues.show.href({ name: 'VDM_2026_99' }), PAGE_REQUEST),
    )
    assert.equal(page.status, 404)
    assert.deepEqual(page.links, [FRONT])

    let refused = await readErrorPage(
      browser.sendBytes(routes.auth.signOut.href(), new TextEncoder().encode('_csrf=stale'), {
        ...PAGE_REQUEST,
        'Content-Type': 'application/x-www-form-urlencoded',
      }),
    )
    assert.equal(refused.status, 403)
    assert.equal(refused.title, 'Akce se neprovedla · Publikace')
  })

  it('leaves a script and another app the bare answer', async () => {
    let response = await app.browser().get('/nothing-here', { Accept: '*/*' })
    assert.equal(response.status, 404)
    assert.match(response.headers.get('Content-Type') ?? '', /^text\/plain/)
  })
})
