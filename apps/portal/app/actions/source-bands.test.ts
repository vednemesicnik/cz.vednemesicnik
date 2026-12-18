import { setTimeout as sleep } from 'node:timers/promises'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { EVA, JANA, MARIE, startTestApp, type TestApp, textOf } from '../test-app.server.ts'

let testApp: TestApp

async function overviewOf(account: typeof MARIE): Promise<string> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return textOf(browser.get(routes.home.href()))
}

async function htmlOf(account: typeof MARIE): Promise<string> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return (await browser.get(routes.home.href())).text()
}

describe('the sources’ cards on the overview', () => {
  before(async () => {
    testApp = await startTestApp('source-bands')
  })

  after(async () => {
    await testApp.close()
  })

  it('draws what waits and how things stand above the sections, each card a link to its work', async () => {
    let page = await overviewOf(MARIE)
    assert.match(page, /Čeká na vás[\s\S]*Moje úkoly[\s\S]*Žádosti o účet[\s\S]*Jak to stojí/)
    assert.match(page, /nejbližší termín/)
    assert.match(page, /nejstarší čeká 4 dny/)
    assert.match(page, /9 z 14<[\s\S]*?schváleno/)
    let html = await htmlOf(MARIE)
    assert.match(html, /href="http:\/\/[^"]*\/_fake\/sources\/ukoly\/work"/)
  })

  it('never waits for the sheet, and shows its answer with its age on the next view', async () => {
    await overviewOf(MARIE)
    await sleep(50)
    let page = await overviewOf(MARIE)
    assert.match(page, /Přihlášky za člena[\s\S]*nejstarší čeká 12 dní/)
    assert.match(page, /termín \d+\. \d+\. už byl/)
    assert.match(page, /stav z \d+:\d\d/)
  })

  it('draws no band for somebody nothing waits for', async () => {
    let page = await overviewOf(EVA)
    assert.doesNotMatch(page, /Čeká na vás|Jak to stojí/)
  })

  it('says that nothing waits, keeping the card and its link', async () => {
    testApp.sources.setMode('ukoly', 'zero')
    let page = await overviewOf(JANA)
    assert.match(page, /Moje úkoly[\s\S]*Nic nečeká/)
  })
})

describe('the sources’ cards when a source fails', () => {
  before(async () => {
    testApp = await startTestApp('source-bands-failing')
    testApp.sources.setMode('ukoly', 'bad-signature')
    testApp.sources.setMode('ucty', 'failing')
    testApp.sources.setMode('tabulka', 'empty')
    testApp.sources.setMode('publikace', 'more-than-counts')
  })

  after(async () => {
    await testApp.close()
  })

  it('draws no card of a source that refused, failed or answered nothing, and no name ever', async (t) => {
    t.mock.method(console, 'error', () => {})
    await overviewOf(MARIE)
    await sleep(50)
    let page = await overviewOf(MARIE)
    assert.doesNotMatch(page, /Moje úkoly|Žádosti o účet|Přihlášky za člena|Čeká na vás/)
    assert.match(page, /Jak to stojí[\s\S]*9 z 14<[\s\S]*?schváleno/)
    let html = await htmlOf(MARIE)
    assert.doesNotMatch(html, /Petr Malý|petr\.maly|elsewhere\.external\.test/)
  })
})

describe('the sources’ cards when a source is slow', () => {
  before(async () => {
    testApp = await startTestApp('source-bands-slow')
    testApp.sources.setMode('ucty', 'slow')
  })

  after(async () => {
    await testApp.close()
  })

  it('draws the page without a source past half a second, and its answer on the next view', async () => {
    let started = performance.now()
    let page = await overviewOf(MARIE)
    assert.ok(performance.now() - started < 790, 'the page did not wait for the slow source')
    assert.doesNotMatch(page, /Žádosti o účet/)
    await sleep(900)
    assert.match(await overviewOf(MARIE), /Žádosti o účet[\s\S]*nejstarší čeká 4 dny/)
  })
})
