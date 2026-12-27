import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { type SeededTask, seedTasks, workOf } from '../../seed-tasks.server.ts'
import {
  addBoard,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../../test-app.server.ts'

type Move = Exclude<keyof typeof routes.tasks, 'add' | 'create' | 'edit' | 'show' | 'update'>

let testApp: TestApp
let jana: TestBrowser
let marie: TestBrowser

const BOARD = routes.board.href({ key: 'spolek' })
const BY_DRAG = '?from=board&by=drag'
const NOT_SAVED = /Změna se neuložila\. Na stránce vidíte aktuální stav\./

function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 9, title, ...changes }
}

const TASKS: readonly SeededTask[] = [
  task('Doména'),
  task('Krabice'),
  task('Stánek', { isReady: true }),
  task('Zpráva', { isReady: true, steps: [{ by: 'jana', daysAgo: 3, move: 'take' }] }),
  task('Archiv', { isReady: true, steps: workOf('jana', { started: 2, taken: 3 }) }),
]

function hrefOf(move: Move, number: number, search = BY_DRAG): string {
  return routes.tasks[move].href({ key: 'spolek', number: String(number) }) + search
}

async function pageOf(browser: TestBrowser, href: string): Promise<string> {
  return (await textOf(browser.get(href))).replaceAll(NBSP, ' ')
}

/** The cards of a column of the board, top to bottom. */
function cardsOf(page: string, column: string): { id: string; isChanged: boolean; name: string }[] {
  let section = new RegExp(`<section [^>]*data-drag-column="${column}"[\\s\\S]*?</section>`)
  let items = (section.exec(page)?.[0] ?? '').split('<li ').slice(1)
  return items.map((item) => ({
    id: /data-drag-card="([^"]+)"/.exec(item)![1]!,
    isChanged: /<article [^>]*data-changed/.test(item),
    name: />([^<>]+)<\/a>/.exec(item)![1]!,
  }))
}

function namesOf(page: string, column: string): string {
  return cardsOf(page, column)
    .map(({ isChanged, name }) => name + (isChanged ? '*' : ''))
    .join(' ')
}

function idsOf(page: string, column: string): string {
  return cardsOf(page, column)
    .map(({ id }) => id)
    .join(',')
}

/** Sends what a drop sends, on the version the task has now or the one given. */
async function drop(
  move: Move,
  number: number,
  fields: Record<string, string> = {},
  { browser = jana, search = BY_DRAG } = {},
): Promise<Response> {
  let taskPage = await pageOf(browser, hrefOf(move, number, '').replace(/\/[^/]+$/, ''))
  return browser.post(hrefOf(move, number, search), {
    _csrf: await browser.csrfToken(routes.home.href()),
    version: /name="version"[^>]*value="(\d+)"/.exec(taskPage)?.[1] ?? '',
    ...fields,
  })
}

describe('a card dropped on the board (12b, 12d)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('drop-task')
    ;[jana, marie] = [testApp.browser(), testApp.browser()] as const
    await marie.signIn(MARIE)
    await jana.signIn(JANA)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
    await seedTasks(testApp.database, 'spolek', TASKS)
  })

  afterEach(() => testApp.close())

  it('stands where it was dropped, marked once and without a toast', async () => {
    let seen = idsOf(await pageOf(jana, BOARD), 'ready')
    let answer = await drop('ready', 2, { seen, to: '1' })
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('location'), BOARD)
    let page = await pageOf(jana, BOARD)
    assert.equal(namesOf(page, 'ready'), 'Stánek Krabice* Zpráva')
    assert.doesNotMatch(page, /Úkol #2/)
    assert.equal(namesOf(await pageOf(jana, BOARD), 'ready'), 'Stánek Krabice Zpráva')
  })

  it('changes the order of its own column', async () => {
    let seen = idsOf(await pageOf(jana, BOARD), 'backlog')
    let answer = await drop('order', 2, { seen, to: '0' }, { search: `${BY_DRAG}&order=backlog` })
    assert.equal(answer.headers.get('location'), BOARD)
    assert.equal(namesOf(await pageOf(jana, BOARD), 'backlog'), 'Krabice* Doména')
  })

  it('stays on the board as it is now when the order or the task changed', async () => {
    let page = await pageOf(jana, BOARD)
    let [backlog, ready] = [idsOf(page, 'backlog'), idsOf(page, 'ready')]
    await drop('ready', 1, { seen: ready, to: '0' }, { browser: marie })
    for (let refused of [
      () => drop('ready', 2, { seen: ready, to: '0' }),
      () => drop('order', 2, { seen: backlog, to: '0' }, { search: `${BY_DRAG}&order=backlog` }),
      () => drop('stop', 5, { seen: ready, to: '0', version: '1' }),
    ]) {
      let answer = await refused()
      assert.equal(answer.headers.get('location'), BOARD)
      page = await pageOf(jana, BOARD)
      assert.match(page, NOT_SAVED)
      assert.equal(namesOf(page, 'backlog'), 'Krabice')
      assert.equal(namesOf(page, 'ready'), 'Doména Stánek Zpráva')
      assert.equal(namesOf(page, 'started'), 'Archiv')
    }
  })

  it('says on a filtered board where it went, and goes where a button would put it', async () => {
    let answer = await drop('ready', 1, {}, { search: `${BY_DRAG}&solver=none` })
    assert.equal(answer.headers.get('location'), `${BOARD}?solver=none`)
    let page = await pageOf(jana, `${BOARD}?solver=none`)
    assert.equal(namesOf(page, 'ready'), 'Stánek Doména*')
    assert.match(page, /Úkol #1 [^<]*\./)
    assert.equal(namesOf(await pageOf(jana, BOARD), 'ready'), 'Stánek Zpráva Doména')
  })

  it('asks over the board before it goes to the backlog, and keeps its place', async () => {
    let seen = idsOf(await pageOf(jana, BOARD), 'backlog')
    let search = `${BY_DRAG}&to=1&seen=${encodeURIComponent(seen)}`
    let question = await pageOf(jana, hrefOf('askBacklog', 4, search))
    assert.match(question, /Vrátit úkol „Zpráva“ do zásobníku\?/)
    assert.match(question, /data-drag-column="backlog"/)
    assert.match(question, new RegExp(`<a (?=[^>]*data-dialog-cancel)[^>]*href="${BOARD}"`))
    assert.match(question, /<input (?=[^>]*name="to")(?=[^>]*value="1")/)
    assert.match(question, new RegExp(`<input (?=[^>]*name="seen")(?=[^>]*value="${seen}")`))
    let action = /<form [^>]*action="([^"]*\/backlog[^"]*)"/.exec(question)![1]!
    assert.equal(action.replaceAll('&amp;', '&'), hrefOf('backlog', 4))

    await drop('backlog', 4, { seen, to: '1' })
    assert.equal(namesOf(await pageOf(jana, BOARD), 'backlog'), 'Doména Zpráva* Krabice')
  })

  it('asks for the result over the board, and comes back to it from a question that is over', async () => {
    let question = await pageOf(jana, hrefOf('askFinish', 5))
    assert.match(question, /Hotovo: Archiv/)
    await drop('finish', 5, { outcome: 'Hotovo.' })
    assert.equal(namesOf(await pageOf(jana, BOARD), 'done'), 'Archiv*')

    let late = await jana.get(hrefOf('askFinish', 5))
    assert.equal(late.headers.get('location'), BOARD)
    assert.match(await pageOf(jana, BOARD), NOT_SAVED)
  })

  it('is refused for a place that says nothing', async () => {
    for (let fields of [
      { seen: 'nobody', to: '0' },
      { seen: '', to: '-1' },
      { seen: '', to: 'top' },
    ]) {
      assert.equal((await drop('ready', 1, fields)).status, 400, JSON.stringify(fields))
    }
    let question = await jana.get(hrefOf('askBacklog', 4, `${BY_DRAG}&to=0&seen=nobody`))
    assert.equal(question.status, 400)
  })

  it('is there for a member of an open board alone', async () => {
    let page = await pageOf(jana, BOARD)
    assert.match(page, /<form (?=[^>]*id="board-drag")(?=[^>]*hidden)/)
    assert.match(page, /<article [^>]*data-movable/)

    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
    await seedTasks(testApp.database, 'sefredakce', TASKS)
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    let other = routes.board.href({ key: 'sefredakce' })
    assert.match(await pageOf(tomas, other), /id="board-drag"/)
    assert.doesNotMatch(await pageOf(marie, other), /id="board-drag"|<article [^>]*data-movable/)
  })
})
