import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { type SeededTask, seedTasks, SPOLEK_TASKS, workOf } from '../seed-tasks.server.ts'
import { addBoard, JANA, MARIE, startTestApp, type TestApp, textOf } from '../test-app.server.ts'

let testApp: TestApp
let jana: TestBrowser
let marie: TestBrowser

function doneTask(daysAgo: number): SeededTask {
  return {
    addedBy: 'marie',
    addedDaysAgo: 50,
    steps: workOf('marie', { done: daysAgo, started: 48, taken: 49 }),
    title: `Hotový před ${daysAgo} dny`,
  }
}

/** What a board says, its markup left out, one bar for any run of it. */
async function boardText(browser: TestBrowser, key: string): Promise<string> {
  let page = await textOf(browser.get(routes.board.href({ key })))
  let main = /<main[\s\S]*<\/main>/.exec(page)?.[0] ?? ''
  return main
    .replaceAll(/<style[\s\S]*?<\/style>|<[^>]+>/g, '|')
    .replaceAll(NBSP, ' ')
    .replaceAll(/\s*\|[|\s]*/g, '|')
}

describe('a board (11a)', () => {
  before(async () => {
    testApp = await startTestApp('board')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    type Seeded = [group: string, key: string, name: string, tasks: readonly SeededTask[]]
    /* A closed board leaves its group to the next one. */
    let closed: Seeded[] = [
      ['redakce', 'redakce', 'Redakce', SPOLEK_TASKS.slice(1, 6)],
      ['vybor', 'ples', 'Ples', []],
    ]
    let open: Seeded[] = [
      ['vsichni', 'spolek', 'Spolek', SPOLEK_TASKS],
      ['sefredaktorstvo', 'sefredakce', 'Šéfredakce', [doneTask(29), doneTask(32)]],
      ['redakce', 'archiv', 'Archiv', [SPOLEK_TASKS[3]!, SPOLEK_TASKS[7]!]],
      ['vybor', 'vybor', 'Výbor', []],
      ['grafika', 'grafika', 'Grafika', []],
    ]
    for (let [group, key, name, tasks] of [...closed, ...open]) {
      await addBoard(marie, { group, key, name })
      await seedTasks(testApp.database, key, tasks)
      if (!closed.some(([, closedKey]) => closedKey === key)) continue
      await marie.post(routes.settings.boards.close.href({ key }), {
        _csrf: await marie.csrfToken(routes.settings.index.href()),
      })
    }
    jana = testApp.browser()
    await jana.signIn(JANA)
  })

  after(() => testApp.close())

  it('stands its tasks in columns by state, each with its count', async () => {
    let page = await boardText(jana, 'spolek')
    let columns = [...page.matchAll(/\|(Zásobník|K řešení|Rozpracováno|Hotovo)\|(\d+)\|/g)]
    assert.deepEqual(
      columns.map(([, name, count]) => [name, count]),
      [
        ['Zásobník', '2'],
        ['K řešení', '3'],
        ['Rozpracováno', '2'],
        ['Hotovo', '2'],
      ],
    )
    assert.match(page, /Přidat úkol/)
  })

  it('leaves out a cancelled task and one finished over 30 days ago', async () => {
    let page = await boardText(jana, 'spolek')
    assert.doesNotMatch(page, /Zajistit autobus|Vyúčtovat podzimní číslo/)
  })

  it('holds a done task for 30 days', async () => {
    let page = await boardText(marie, 'sefredakce')
    assert.match(page, /\|Hotovo\|1\|Hotový před 29 dny\|/)
    assert.doesNotMatch(page, /před 32 dny/)
  })

  it('says on a card by when the task is, that it has passed and that it is free (11b)', async () => {
    let page = await boardText(jana, 'spolek')
    assert.match(page, /od 9 do 17\|#6\|do \d+\. \d+\.( \d{4})? · po termínu\|Volný\|/)
    assert.match(page, /Sehnat korektora\|#10\|Volný\|/)
    assert.match(page, /Přeskládat krabice ve skladu\|#5\|Objednat samolepky/)
    assert.match(page, /Zaplatit hosting na rok\|#3\|hotovo \d+\. \d+\.( \d{4})?\|JN\|Vy\|/)
  })

  it('leads to its archive from the tabs over it and from the foot of _Hotovo_', async () => {
    let page = await boardText(jana, 'spolek')
    assert.match(page, /\|Nástěnka\|Archiv\|/)
    assert.equal(page.match(/Starší jsou v/g)?.length, 1)
    assert.match(page, /\|Marie Horáková\|Starší jsou v\|archivu\|\.\|$/)
    assert.match(await boardText(jana, 'redakce'), /\|Nástěnka\|Archiv\|.*\|Starší jsou v\|/)
    let markup = await textOf(jana.get(routes.board.href({ key: 'spolek' })))
    assert.match(
      markup,
      /<a href="\/boards\/spolek" aria-current="page"[^>]*>Nástěnka<\/a><a href="\/boards\/spolek\/archive"[^>]*>Archiv</,
    )
    assert.match(markup, /<a href="\/boards\/spolek\/archive"[^>]*>archivu<\/a>/)
  })

  it('puts the person who looks first among the solvers', async () => {
    assert.match(await boardText(jana, 'spolek'), /\|JN\|EP\|TD\|\+1\|Vy a 3 další\|/)
    assert.match(await boardText(marie, 'spolek'), /\|MH\|EP\|TD\|\+1\|Vy a 3 další\|/)
    assert.match(await boardText(marie, 'spolek'), /\|Jana Nováková a Eliška Procházková\|/)
  })

  it('invites a member of an empty board to add a task, and no column stands there (11d)', async () => {
    let page = await boardText(marie, 'vybor')
    assert.match(page, /Na nástěnce zatím nic není\|Zapište, co je potřeba udělat\./)
    assert.doesNotMatch(page, /Zásobník\|/)
  })

  it('invites an administrator outside the group to nothing (11d, 11e)', async () => {
    let empty = await boardText(marie, 'grafika')
    assert.match(empty, /Na nástěnce zatím nic není/)
    assert.doesNotMatch(empty, /Zapište|Přidat úkol/)

    let board = await boardText(marie, 'sefredakce')
    assert.match(
      board,
      /Nejste ve skupině sefredaktorstvo@vednemesicnik\.test\. Úkoly můžete jen číst a mazat\. Úkol smažete v jeho detailu\./,
    )
    assert.doesNotMatch(board, /Přidat úkol/)
  })

  it('tells a board whose tasks are over from one that never had any (11h)', async () => {
    let over = await boardText(marie, 'archiv')
    assert.match(
      over,
      /Na nástěnce už nic není\|Zrušené úkoly se tu nezobrazují, hotové jen prvních 30 dní\.\|Přejít do archivu\|/,
    )
    assert.doesNotMatch(over, /Zapište/)

    let never = await boardText(marie, 'ples')
    assert.match(never, /\|Na nástěnce žádný úkol nebyl\|/)
    assert.doesNotMatch(never, /Zapište|Zásobník\||Přejít do archivu/)
  })

  it('says a closed board is only read, to its members and to an administrator (11e)', async () => {
    for (let browser of [jana, marie]) {
      let page = await boardText(browser, 'redakce')
      assert.match(page, /Nástěnka je zavřená od \d+\. \d+\. \d{4}\. Úkoly na ní jde jen číst\./)
      assert.match(page, /\|K řešení\|1\|/)
      assert.match(page, /· po termínu\|/)
      assert.doesNotMatch(page, /Přidat úkol|Volný/)
    }
  })
})
