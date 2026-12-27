import { setTimeout as sleep } from 'node:timers/promises'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { after, before, describe, it, type TestContext } from 'remix/test'

import { renderToString } from 'remix/component/server'

import { FAKE_CATALOGUE } from '../fake-sources.server.ts'
import { routes } from '../routes.ts'
import type { SourceCard } from '../sources/answer.ts'
import { CATALOGUE } from '../sources/catalogue.ts'
import { SourceGroups } from './source-groups.tsx'
import { EVA, JANA, MARIE, startTestApp, type TestApp, textOf } from '../test-app.server.ts'

let testApp: TestApp

async function overviewOf(account: typeof MARIE): Promise<string> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return textOf(browser.get(routes.home.href()))
}

/**
 * The overview once it shows `expected`: an answer that came after the page was drawn is kept for
 * the views after it, and how soon depends on the machine.
 */
function laterOverviewOf(
  account: typeof MARIE,
  expected: RegExp,
  testContext: TestContext,
): Promise<string> {
  return testContext.waitFor(
    async () => {
      let page = await overviewOf(account)
      assert.match(page, expected)
      return page
    },
    { timeout: 10_000 },
  )
}

async function htmlOf(account: typeof MARIE): Promise<string> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return (await browser.get(routes.home.href())).text()
}

describe('the sources’ cards on the overview', () => {
  before(async () => {
    testApp = await startTestApp('source-groups')
  })

  after(async () => {
    await testApp.close()
  })

  it('draws what waits and how the work goes above the sections, each card a link to its work', async () => {
    let page = await overviewOf(MARIE)
    assert.match(
      page,
      /Čeká na vás[\s\S]*Žádosti o účet[\s\S]*Položky ke kontrole[\s\S]*Články ke korektuře[\s\S]*Schůzky k vyřízení[\s\S]*Moje úkoly[\s\S]*Jak postupuje práce[\s\S]*Články ve vydání[\s\S]*Volné úkoly<[\s\S]*?na vašich nástěnkách/,
    )
    /* Publikace's waiting cards name only the source; its progress card names the issue too. */
    assert.match(page, /Publikace<[\s\S]*?Položky ke kontrole/)
    assert.match(page, /Publikace · rozpracované vydání<[\s\S]*?9 z 14/)
    assert.match(page, /Položky ke kontrole<[\s\S]*?nejdéle čeká 2 dny/)
    assert.match(page, /Články ke korektuře<[\s\S]*?čeká 1 den/)
    assert.match(page, /nejbližší termín/)
    assert.match(page, /nejdéle čeká 4 dny/)
    assert.match(page, /9 z 14<[\s\S]*?schváleno/)
    let html = await htmlOf(MARIE)
    assert.match(html, /href="http:\/\/[^"]*\/_fake\/sources\/ukoly\/work"/)
  })

  it('never waits for the sheet, and shows its answer with its age on a later view', async (testContext) => {
    let page = await laterOverviewOf(
      MARIE,
      /Přihlášky za člena[\s\S]*nejdéle čeká 12 dní/,
      testContext,
    )
    assert.match(page, /termín \d+\. \d+\. už byl/)
    assert.match(page, /stav v \d+:\d\d/)
  })

  it('draws no group for somebody nothing waits for', async () => {
    let page = await overviewOf(EVA)
    assert.doesNotMatch(page, /Čeká na vás|Jak postupuje práce/)
  })

  it('says that nothing waits, keeping the card and its link', async () => {
    testApp.sources.setMode('ukoly', 'zero')
    let page = await overviewOf(JANA)
    assert.match(page, /Moje úkoly[\s\S]*Nic nečeká/)
  })
})

describe('the sources’ cards when a source fails', () => {
  before(async () => {
    testApp = await startTestApp('source-groups-failing')
    testApp.sources.setMode('ukoly', 'bad-signature')
    testApp.sources.setMode('zadosti', 'failing')
    testApp.sources.setMode('tabulka', 'empty')
    testApp.sources.setMode('schuzky', 'empty')
    testApp.sources.setMode('publikace', 'more-than-counts')
  })

  after(async () => {
    await testApp.close()
  })

  it('draws no card of a source that refused, failed or answered nothing, and no name ever', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await overviewOf(MARIE)
    await sleep(50)
    let page = await overviewOf(MARIE)
    assert.doesNotMatch(
      page,
      /Moje úkoly|Volné úkoly|Žádosti o účet|Přihlášky za člena|Schůzky k vyřízení/,
    )
    /* Publikace answered beside its names, and only its counts are drawn. */
    assert.match(page, /Čeká na vás[\s\S]*Položky ke kontrole[\s\S]*Články ke korektuře/)
    assert.match(page, /Jak postupuje práce[\s\S]*9 z 14<[\s\S]*?schváleno/)
    let html = await htmlOf(MARIE)
    assert.doesNotMatch(html, /Petr Malý|petr\.maly|elsewhere\.external\.test/)
  })
})

describe('the sources’ cards when a source is slow', () => {
  before(async () => {
    testApp = await startTestApp('source-groups-slow')
    testApp.sources.setMode('zadosti', 'slow')
  })

  after(async () => {
    await testApp.close()
  })

  it('draws the page while a source has yet to answer, and its answer on a later view', async (testContext) => {
    let page = await overviewOf(MARIE)
    assert.equal(testApp.releaseSlowSources(), 1, 'the page did not wait for the slow source')
    assert.doesNotMatch(page, /Žádosti o účet/)
    await laterOverviewOf(MARIE, /Žádosti o účet[\s\S]*nejdéle čeká 4 dny/, testContext)
  })
})

const AT = Temporal.Instant.from('2026-12-17T09:00:00Z')

function card(fields: Partial<SourceCard>): SourceCard {
  return {
    count: 2,
    dueOn: null,
    href: 'https://zdroj.vednemesicnik.test/',
    kind: 'requests',
    oldestAt: null,
    total: null,
    ...fields,
  }
}

describe('a source card with a foot of its own', () => {
  async function ukolyCard(fields: Partial<SourceCard>): Promise<string> {
    let source = CATALOGUE.find(({ name }) => name === 'ukoly')!
    let html = await renderToString(
      <SourceGroups
        at={AT}
        cards={[{ card: card(fields), isUnavailable: false, source, takenAt: null }]}
      />,
    )
    return html.replaceAll('\u00a0', ' ')
  }

  it('says it while the answer has no day, and gives way to the day and to nothing waiting', async () => {
    assert.match(await ukolyCard({ kind: 'my-tasks' }), /bez termínu/)
    let dated = await ukolyCard({ dueOn: Temporal.PlainDate.from('2026-12-20'), kind: 'my-tasks' })
    assert.match(dated, /nejbližší termín ne 20\. 12\./)
    assert.doesNotMatch(dated, /bez termínu/)
    let empty = await ukolyCard({ count: 0, kind: 'my-tasks' })
    assert.match(empty, /Nic nečeká/)
    assert.doesNotMatch(empty, /bez termínu/)
  })

  it('keeps a progress card without a total narrow, with no bar, at 0 too', async () => {
    for (let count of [0, 7]) {
      let html = await ukolyCard({ count, kind: 'free-tasks' })
      assert.match(html, /na vašich nástěnkách/)
      assert.doesNotMatch(html, / data-wide=|style="width|Nic nečeká/)
    }
  })
})

describe('a source card whose source did not answer', () => {
  it('stands where its last answer put it, with a dash, the sentence, and no bar or age', async () => {
    let takenAt = Temporal.Instant.from('2026-12-17T08:40:00Z')
    let zadosti = FAKE_CATALOGUE.find((source) => source.name === 'zadosti')!
    let publikace = CATALOGUE.find((source) => source.name === 'publikace')!
    let html = await renderToString(
      <SourceGroups
        at={AT}
        cards={[
          { card: card({}), isUnavailable: true, source: zadosti, takenAt },
          {
            card: card({ count: 9, kind: 'issue-progress', total: 14 }),
            isUnavailable: true,
            source: publikace,
            takenAt,
          },
        ]}
      />,
    )
    assert.equal(html.match(/data-state="unavailable"/g)?.length, 2)
    assert.equal(html.replaceAll('\u00a0', ' ').match(/Počet teď není k dispozici\./g)?.length, 2)
    assert.doesNotMatch(html, /9 z 14|stav v|style="width/)
  })
})
