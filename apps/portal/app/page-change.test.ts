import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readPageChange } from '@vednemesicnik/server-kit/fixtures/page-change.ts'
import { after, before, describe, it } from 'remix/test'

import { ORDER_SECTIONS_QUERY, routes } from './routes.ts'
import { MARIE, startTestApp, type TestApp } from './test-app.server.ts'

let testApp: TestApp
let marie: ReturnType<TestApp['browser']>

async function add(email: string): Promise<Response> {
  let token = await marie.csrfToken(routes.settings.index.href())
  return marie.post(routes.settings.admins.add.href(), { _csrf: token, email })
}

describe('a page change that waits or fails in Portál', () => {
  before(async () => {
    testApp = await startTestApp('page-change')
    marie = testApp.browser()
    await marie.signIn(MARIE)
  })
  after(() => testApp.close())

  it('has its line on every page, and says a failure on a page of the signed-in', async () => {
    let signIn = readPageChange(await (await testApp.browser().get(routes.signIn.href())).text())
    assert.equal(signIn.isWaitDrawn, true)
    assert.equal(signIn.failure, null)

    let ordering = `${routes.settings.index.href()}${ORDER_SECTIONS_QUERY}`
    for (let path of [routes.home.href(), routes.links.index.href(), ordering]) {
      let page = readPageChange(await (await marie.get(path)).text())
      assert.equal(page.isWaitDrawn, true, path)
      assert.deepEqual(page.failure, { isSendSaidByPage: false, pageHref: path }, path)
    }
  })

  it('says a failure in the dialog that stands over the page, and leads its send to Settings', async () => {
    await add('pavel.novy@vednemesicnik.test')
    let settings = await (await marie.get(routes.settings.index.href())).text()
    let [, ask = ''] = /href="(\/admin\/settings\/admins\/[^"]+\/remove)"/.exec(settings) ?? []

    let page = readPageChange(await (await marie.get(ask)).text())
    assert.equal(page.failure, null)
    assert.equal(page.isFailureInDialog, true)
    assert.deepEqual(page.returnHrefs, [routes.settings.index.href()])
  })

  it('leads to Settings from the form refused at an address nobody can open', async () => {
    let refused = await add('nekdo@external.test')
    assert.equal(refused.status, 400)
    let page = readPageChange(await refused.text())
    assert.equal(page.failure?.pageHref, routes.settings.index.href())
  })
})
