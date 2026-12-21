import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readPageChange } from '@vednemesicnik/server-kit/fixtures/page-change.ts'
import { after, before, describe, it } from 'remix/test'

import {
  type Browser,
  guestBrowser,
  GUEST,
  requestLink,
  signedIn,
  startMeetings,
  testApp,
} from './actions/meetings/meeting-steps.server.ts'
import { meetingWithLink, visitorSend } from './actions/meetings/open-link-steps.server.ts'
import { routes } from './routes.ts'
import { EVA, MARIE } from './test-app.server.ts'

let jakub: Browser
let key: string
let sharedPath: string
let meetingPath: string

async function read(browser: Browser, path: string) {
  return readPageChange(await (await browser.get(path)).text())
}

describe('a page change that waits or fails in Schůzky', () => {
  before(async () => {
    await startMeetings('page-change')
    ;({ jakub, key, path: sharedPath } = await meetingWithLink())
    meetingPath = routes.meetings.show.href({ key })
  })
  after(() => testApp.close())

  it('has its line on every page, and says a failure to members and guests', async () => {
    assert.equal((await read(testApp.browser(), routes.signIn.href())).isWaitDrawn, true)

    let guest = await guestBrowser(key)
    for (let browser of [jakub, guest]) {
      let page = await read(browser, meetingPath)
      assert.equal(page.isWaitDrawn, true)
      assert.deepEqual(page.failure, { isSendSaidByPage: false, pageHref: meetingPath })
    }
  })

  it('says a failure in the dialog that stands over the meeting, and leads its send back to it', async () => {
    for (let ask of [
      routes.meetings.askCancel.href({ key }),
      routes.meetings.askSharedNew.href({ key }),
      routes.meetings.askSharedOff.href({ key }),
    ]) {
      let page = await read(jakub, ask)
      assert.equal(page.failure, null, ask)
      assert.equal(page.isFailureInDialog, true, ask)
      assert.ok(page.returnHrefs.includes(meetingPath), ask)
    }
  })

  it('offers no page after a send from the card that is drawn once', async () => {
    let visitor = testApp.browser()
    await visitorSend(visitor, sharedPath)
    let card = await read(visitor, sharedPath)
    assert.deepEqual(card.failure, { isSendSaidByPage: false, pageHref: null })
  })

  it('says on the card of somebody not invited that the overview did not open', async () => {
    let page = await read(await signedIn(EVA), meetingPath)
    assert.equal(page.failure?.pageHref, meetingPath)
  })

  it('says on the card after a link was asked for that the way back did not open', async () => {
    let stranger = testApp.browser()
    await requestLink(stranger, key, GUEST)
    let html = await (await stranger.get(meetingPath)).text()
    assert.match(html, /Zadat jinou adresu/)
    assert.equal(readPageChange(html).failure?.pageHref, meetingPath)
  })

  it('leads to Settings from the form refused at an address nobody can open', async () => {
    let marie = await signedIn(MARIE)
    let refused = await marie.post(routes.settings.addAccess.href(), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
      email: GUEST,
      kind: 'account',
    })
    assert.equal(refused.status, 400)
    let page = readPageChange(await refused.text())
    assert.equal(page.failure?.pageHref, routes.settings.index.href())
  })
})
