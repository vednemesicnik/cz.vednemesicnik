import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { seedTasks, SPOLEK_TASKS } from '../../seed-tasks.server.ts'
import {
  addBoard,
  EVA,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../../test-app.server.ts'

let testApp: TestApp
let jana: TestBrowser
let marie: TestBrowser

/** The text of a task's page, its markup left out. */
async function taskText(browser: TestBrowser, number: number, key = 'spolek'): Promise<string> {
  let page = await textOf(browser.get(routes.tasks.show.href({ key, number: String(number) })))
  let main = /<main[\s\S]*<\/main>/.exec(page)?.[0] ?? ''
  return main.replaceAll(/<style[\s\S]*?<\/style>|<[^>]+>/g, '|').replaceAll(/\|+/g, '|')
}

describe('the page of a task', () => {
  before(async () => {
    testApp = await startTestApp('show-task')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    for (let [group, key, name] of [
      ['vsichni', 'spolek', 'Spolek'],
      ['sefredaktorstvo', 'sefredakce', 'Šéfredakce'],
      ['redakce', 'redakce', 'Redakce'],
    ] as const) {
      await addBoard(marie, { group, key, name })
      await seedTasks(testApp.database, key, SPOLEK_TASKS)
    }
    await marie.post(routes.settings.boards.close.href({ key: 'redakce' }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
    jana = testApp.browser()
    await jana.signIn(JANA)
  })

  after(() => testApp.close())

  it('shows its texts, who solves it and its facts', async () => {
    let page = await taskText(jana, 1)
    assert.match(page, /K řešení\|od /)
    assert.match(page, /\|Tomáš Dvořák\|od /)
    assert.match(page, /https:\/\/granty\.external\.test\/navod-zprava\| \(otevře se/)
    assert.match(page, /Vlákno na Slacku\| \(otevře se v nové záložce\)\|slack\.external\.test\|/)
    assert.match(page, /Eliška Procházková, \d+\. \p{L}+ \d{4}\|Číslo\|Spolek #1\|/u)
    assert.match(page, /Vzato k řešení\| · Tomáš Dvořák\|/)
  })

  it('calls the person themselves Vy, and says that an open task is late', async () => {
    let page = await taskText(jana, 2)
    assert.match(page, /Rozpracováno\|(dnes )?od /)
    assert.match(page, /\|Vy\|od /)
    assert.match(page, /\|Eliška Procházková\|od /)
    assert.match(page, / · po termínu\|/)
  })

  it('opens a finished one with its result, and never calls it late', async () => {
    let page = await taskText(jana, 3)
    assert.match(page, /\|Výsledek\|Zaplaceno na rok[^|]+\|Popis\|/)
    assert.match(page, /Dokončeno\| · Jana Nováková\|Výsledek\|Zaplaceno/)
    assert.doesNotMatch(page, /po termínu/)
  })

  it('says of a cancelled one why, and that the history names who solved it', async () => {
    let page = await taskText(jana, 4)
    assert.match(page, /\|Důvod zrušení\|Výlet se nekoná/)
    assert.match(page, /Nikdo\. V historii najdete, kdo úkol před zrušením řešil\./)
    assert.match(page, /Zrušeno\| · Marie Horáková\|Dosavadní řešitel: Tomáš Dvořák\|/)
  })

  it('names in the history everybody who lost the task', async () => {
    let page = await taskText(jana, 5)
    assert.match(page, /Dosavadní řešitelé: Eliška Procházková, Jana Nováková\|/)
    assert.match(page, /Odebrání řešitele\| · Jana Nováková\|Řešitel mimo skupinu: Tomáš Dvořák\|/)
    assert.doesNotMatch(page, /\|Řešitelé\|/)
  })

  it('tells an administrator outside the group that they only read', async () => {
    let page = await taskText(marie, 1, 'sefredakce')
    assert.match(page, /Nejste ve skupině sefredaktorstvo@vednemesicnik\.test\./)
    assert.doesNotMatch(await taskText(marie, 1), /Nejste ve skupině/)
  })

  it('says on a closed board that its tasks are only read', async () => {
    assert.match(await taskText(jana, 1, 'redakce'), /Nástěnka je zavřená od [\d. ]+\. Úkoly na/)
  })

  it('puts the state beside the title and what can be done at the end of its header', async () => {
    let headerOf = async (browser: TestBrowser, key: string) => {
      let page = await textOf(browser.get(routes.tasks.show.href({ key, number: '1' })))
      return /<header [^>]*data-detail-header=[\s\S]*?<\/header>/.exec(page)?.[0] ?? ''
    }

    let [about = '', actions = ''] = (await headerOf(jana, 'spolek')).split(
      'data-detail-header-actions',
    )
    assert.match(about, /data-detail-header-about[\s\S]*<h1[\s\S]*<\/h1>[\s\S]*>K řešení</)
    assert.match(actions, />\s*Vezmu si to\s*<[\s\S]*>\s*Upravit\s*</)

    /* An administrator outside the group can only delete the task, and on a closed board nobody
       can do anything. */
    let outside = (await headerOf(marie, 'sefredakce')).split('data-detail-header-actions')[1] ?? ''
    assert.match(outside, /Smazat úkol…/)
    assert.doesNotMatch(outside, /Upravit/)
    let closed = await headerOf(jana, 'redakce')
    assert.match(closed, /<h1/)
    assert.doesNotMatch(closed, /data-detail-header-actions/)
  })

  it('answers 404 where the board is not theirs as where there is no task', async () => {
    let status = async (browser: TestBrowser, key: string, number: string) =>
      (await browser.get(routes.tasks.show.href({ key, number }))).status

    assert.equal(await status(jana, 'sefredakce', '1'), 404)
    assert.equal(await status(jana, 'nikde', '1'), 404)
    for (let number of ['99', '0', '01', '1e0', '-1', '99999999999999999999']) {
      assert.equal(await status(jana, 'spolek', number), 404, number)
    }
    let eva = testApp.browser()
    await eva.signIn(EVA)
    assert.equal(await status(eva, 'spolek', '1'), 404)
  })

  it('names no board while the group cannot be checked, but lets an administrator read', async () => {
    testApp.membership.setMode('unavailable')
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)

    let page = await taskText(tomas, 1)
    assert.match(page, /Členství teď nelze ověřit/)
    assert.doesNotMatch(page, /Napsat závěrečnou zprávu|Spolek/)

    let administrator = testApp.browser()
    await administrator.signIn(MARIE)
    assert.match(await taskText(administrator, 1), /Napsat závěrečnou zprávu/)
    testApp.membership.setMode('answers')
  })
})
