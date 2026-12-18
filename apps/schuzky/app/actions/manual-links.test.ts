import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { MARIE, startTestApp, type TestApp } from '../test-app.server.ts'

let testApp: TestApp

describe('the way to the manual (30a, 30b)', () => {
  before(async () => {
    testApp = await startTestApp('manual-links')
  })

  after(async () => {
    await testApp.close()
  })

  it('ends the sign-in with the page foot to the whole manual', async () => {
    let html = await (await testApp.browser().get(routes.signIn.href())).text()
    assert.match(html, /<footer data-page-foot="" [^>]*><a href="\/manual" [^>]*>Manuál/)
  })

  it('puts Manuál under Odhlásit se in the panel, in the column and the menu', async () => {
    let browser = testApp.browser()
    await browser.signIn(MARIE)
    let html = await (await browser.get(routes.home.href())).text()
    let rows = html.match(/Odhlásit se<\/button><\/form><a data-panel-manual="" href="\/manual"/g)
    assert.equal(rows?.length, 2)
  })
})
