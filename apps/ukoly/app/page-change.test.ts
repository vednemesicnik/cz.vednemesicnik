import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readPageChange } from '@vednemesicnik/server-kit/fixtures/page-change.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from './routes.ts'
import { addBoard, MARIE, startTestApp, type TestApp } from './test-app.server.ts'

let testApp: TestApp
let marie: TestBrowser

const SETTINGS = routes.settings.index.href()

describe('a page change that waits or fails in Úkoly', () => {
  before(async () => {
    testApp = await startTestApp('page-change')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
  })
  after(() => testApp.close())

  it('has its line on every page, and says a failure on a page of the signed-in', async () => {
    let signIn = readPageChange(await (await testApp.browser().get(routes.signIn.href())).text())
    assert.equal(signIn.isWaitDrawn, true)
    assert.equal(signIn.failure, null)

    for (let path of [routes.home.href(), routes.board.href({ key: 'spolek' }), SETTINGS]) {
      let page = readPageChange(await (await marie.get(path)).text())
      assert.equal(page.isWaitDrawn, true, path)
      assert.deepEqual(page.failure, { isSendSaidByPage: false, pageHref: path }, path)
    }
  })

  it('says a failure in the dialog that stands over the page, and leads its send to Settings', async () => {
    let close = routes.settings.boards.askClose.href({ key: 'spolek' })
    let page = readPageChange(await (await marie.get(close)).text())

    assert.equal(page.failure, null)
    assert.equal(page.isFailureInDialog, true)
    assert.deepEqual(page.returnHrefs, [SETTINGS])
  })

  it('leads to Settings from the form refused at an address nobody can open', async () => {
    let token = await marie.csrfToken(SETTINGS)
    let refused = await marie.post(routes.settings.admins.add.href(), {
      _csrf: token,
      email: 'nekdo@external.test',
    })
    assert.equal(refused.status, 400)
    let page = readPageChange(await refused.text())
    assert.equal(page.failure?.pageHref, SETTINGS)
  })
})
