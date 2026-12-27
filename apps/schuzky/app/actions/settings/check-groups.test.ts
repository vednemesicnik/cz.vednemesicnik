import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { unknownGroupsOf } from '@vednemesicnik/ui/public/unknown-groups-of.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { EVA, MARIE, startTestApp, type TestApp, textOf } from '../../test-app.server.ts'

const SETTINGS = routes.settings.index.href()
const CHECK = routes.settings.checkGroups.href()
/** The island that asks, mounted on the page. */
const ISLAND = '/unknown-groups-check/component.tsx'
const BOARD = 'vybor@vednemesicnik.test'
const NOTE =
  /<div(?=[^>]* data-unknown-group="vybor@vednemesicnik\.test")(?=[^>]* hidden)[^>]*>.*?Požádejte správce domény o povolení ověřování členství ve skupině vybor@vednemesicnik\.test\. Bez ověření členství tato skupina neumožní zakládat schůzky\./s

let testApp: TestApp

type Browser = ReturnType<TestApp['browser']>

async function add(browser: Browser, group: string): Promise<Response> {
  let _csrf = await browser.csrfToken(SETTINGS)
  return browser.post(routes.settings.addAccess.href(), { _csrf, email: group, kind: 'group' })
}

/** Marie, with _Výbor spolku_ listed. */
async function administrator(): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(MARIE)
  await add(browser, BOARD)
  return browser
}

/** What the page's island asks once the page stands, read as it reads the answer. */
async function check(browser: Browser): Promise<readonly unknown[]> {
  let response = await browser.post(CHECK, { _csrf: await browser.csrfToken(SETTINGS) })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  return unknownGroupsOf(await response.json())
}

describe('Settings › the groups the membership service does not know', () => {
  beforeEach(async () => {
    testApp = await startTestApp('check-groups')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('draws a hidden note under each group without waiting, and the page asks once it stands', async () => {
    let marie = await administrator()
    testApp.membership.setMode('unknown-group')
    testApp.askedGroups.length = 0
    let html = await textOf(marie.get(SETTINGS))

    assert.deepEqual(testApp.askedGroups, [])
    assert.match(html, NOTE)
    assert.ok(html.includes(ISLAND))
    assert.ok(html.includes(CHECK))
  })

  it('names an unknown group, and no longer once the service knows it', async () => {
    let marie = await administrator()
    assert.deepEqual(await check(marie), [])

    testApp.membership.setMode('unknown-group')
    assert.deepEqual(await check(marie), [BOARD])

    testApp.membership.setMode('answers')
    assert.deepEqual(await check(marie), [])
  })

  it('says nothing about a group while the service does not answer', async () => {
    let marie = await administrator()
    testApp.membership.setMode('unavailable')

    assert.deepEqual(await check(marie), [])
  })

  it('answers an administrator alone', async () => {
    await administrator()
    let eva = testApp.browser()
    await eva.signIn(EVA)

    let response = await eva.post(CHECK, { _csrf: await eva.csrfToken(routes.home.href()) })

    assert.equal(response.status, 303)
  })

  it('asks nothing without a group or under a dialog', async () => {
    let marie = testApp.browser()
    await marie.signIn(MARIE)
    assert.ok(!(await textOf(marie.get(SETTINGS))).includes(ISLAND))

    await add(marie, BOARD)
    let html = await textOf(marie.get(SETTINGS))
    let removal = /\/settings\/organiser-groups\/[a-z0-9]+\/remove/.exec(html)?.[0] ?? ''
    let dialog = await textOf(marie.get(removal))
    assert.match(dialog, /Odebrat skupinu\?/)
    assert.ok(!dialog.includes(ISLAND))
  })
})
