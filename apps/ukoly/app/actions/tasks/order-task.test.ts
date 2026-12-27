import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { type OrderedColumn, orderSearch } from '../../domain/column-order.ts'
import { routes } from '../../routes.ts'
import { type SeededTask, seedTasks } from '../../seed-tasks.server.ts'
import {
  addBoard,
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

const BOARD = routes.board.href({ key: 'spolek' })

function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 9, title, ...changes }
}

const TASKS: readonly SeededTask[] = [
  task('Doména'),
  task('Samolepky', { dueInDays: -2 }),
  task('Krabice'),
  task('Stánek', { isReady: true }),
  task('Zpráva', { isReady: true, steps: [{ by: 'jana', daysAgo: 3, move: 'take' }] }),
]

async function pageOf(browser: TestBrowser, href: string): Promise<string> {
  return (await textOf(browser.get(href))).replaceAll(NBSP, ' ')
}

function orderMode(column: OrderedColumn, browser = jana): Promise<string> {
  return pageOf(browser, BOARD + orderSearch(column))
}

/** The names of the tasks being ordered, from the buttons that move them. */
function namesOf(page: string): string {
  return [...page.matchAll(/aria-label="Výš: ([^"]+)"/g)].map(([, name]) => name).join(' ')
}

function seenOf(page: string): string {
  return /name="seen"[^>]*value="([^"]+)"/.exec(page)?.[1] ?? ''
}

/** Presses a button of a task in the mode, over the order given or the one it has now. */
async function press(
  number: number,
  direction: string,
  { browser = jana, column = 'backlog' as OrderedColumn, fields = {} } = {},
): Promise<Response> {
  let href = routes.tasks.order.href({ key: 'spolek', number: String(number) })
  return browser.post(href + orderSearch(column), {
    _csrf: await browser.csrfToken(routes.home.href()),
    direction,
    seen: seenOf(await orderMode(column, browser)),
    to: '',
    ...fields,
  })
}

describe('the order mode of a column (12a)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('order-task')
    ;[jana, marie] = [testApp.browser(), testApp.browser()] as const
    await marie.signIn(MARIE)
    await jana.signIn(JANA)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
    await seedTasks(testApp.database, 'spolek', TASKS)
  })

  afterEach(() => testApp.close())

  it('opens from the head of a column people order, for that column alone', async () => {
    let board = await pageOf(jana, BOARD)
    let tools = [...board.matchAll(/<a href="([^"]+\?order=[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
    assert.deepEqual(
      tools.map(([, href, text]) => [href, text!.replaceAll(/<[^>]+>/g, '')]),
      [
        [`${BOARD}?order=backlog`, 'Seřadit: Zásobník'],
        [`${BOARD}?order=ready`, 'Seřadit: K řešení'],
      ],
    )

    let page = await orderMode('ready')
    assert.equal(namesOf(page), 'Stánek Zpráva')
    assert.match(page, /<h1[^>]*>K řešení · řazení<\/h1>/)
    assert.match(page, /Nahoře je nejdůležitější úkol\.</)
    assert.match(page, new RegExp(`href="${BOARD}#column-ready"[^>]*>Ukončit řazení<`))
    assert.match(board, /<section [^>]*id="column-ready"/)
    assert.match(page, /#5 · Vy</)
    assert.match(
      page,
      /<span [^>]*> ?(?:<!--.*?-->)?Myší jde karta přetáhnout i přímo na nástěnce\.</,
    )
    assert.doesNotMatch(page, /Přidat úkol/)
    assert.match(await orderMode('backlog'), /#2 · .*po termínu</)
  })

  it('moves a task by its buttons and comes back to the pressed one', async () => {
    let answer = await press(3, 'top')
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('location'), `${BOARD}?order=backlog`)
    let page = await orderMode('backlog')
    assert.equal(namesOf(page), 'Krabice Doména Samolepky')
    assert.match(page, /Přesunuto: Krabice\. Pozice 1, celkem 3\./)
    assert.match(page, /<button[^>]*autofocus[^>]*aria-label="Na začátek: Krabice"/)

    await press(3, 'down')
    assert.equal(namesOf(await orderMode('backlog')), 'Doména Krabice Samolepky')
    assert.match(await pageOf(jana, BOARD), /Doména[\s\S]*Krabice[\s\S]*Samolepky/)
  })

  it('puts a task where a drag ended, and comes back to its row', async () => {
    let answer = await press(1, '', { fields: { to: '2' } })
    assert.equal(answer.headers.get('location'), `${BOARD}?order=backlog#task-1`)
    let page = await orderMode('backlog')
    assert.equal(namesOf(page), 'Samolepky Krabice Doména')
    assert.match(page, /<li [^>]*id="task-1"/)
  })

  it('refuses a move over an order that changed meanwhile, and shows the order as it is', async () => {
    let seen = seenOf(await orderMode('backlog'))
    await press(3, 'top', { browser: marie })
    let answer = await press(2, 'up', { fields: { seen } })
    assert.equal(answer.headers.get('location'), `${BOARD}?order=backlog`)
    let page = await orderMode('backlog')
    assert.equal(namesOf(page), 'Krabice Doména Samolepky')
    assert.match(page, /Změna se neuložila\. Na stránce vidíte aktuální stav\./)
    assert.doesNotMatch(page, /Přesunuto:/)
  })

  it('puts focus on Ukončit řazení when the task left the column, and on the heading of the board when one is left', async () => {
    let take = async (number: number) =>
      marie.post(routes.tasks.take.href({ key: 'spolek', number: String(number) }), {
        _csrf: await marie.csrfToken(routes.home.href()),
      })
    let seen = seenOf(await orderMode('backlog'))
    await take(2)
    await press(2, 'up', { fields: { seen } })
    assert.match(await orderMode('backlog'), /<a [^>]*autofocus[^>]*>Ukončit řazení</)

    seen = seenOf(await orderMode('backlog'))
    await take(3)
    await press(3, 'up', { fields: { seen } })
    let board = await orderMode('backlog')
    assert.match(board, /<h1 autofocus[^>]*>Spolek<\/h1>/)
    assert.match(board, /Změna se neuložila\./)
    assert.doesNotMatch(board, />: Zásobník</)
  })

  it('asks for a column people order and for a move', async () => {
    let href = routes.tasks.order.href({ key: 'spolek', number: '1' })
    let _csrf = await jana.csrfToken(routes.home.href())
    let seen = seenOf(await orderMode('backlog'))
    let statuses = await Promise.all([
      jana.post(href, { _csrf, direction: 'up', seen }),
      jana.post(`${href}?order=started`, { _csrf, direction: 'up', seen }),
      jana.post(`${href}?order=backlog`, { _csrf, direction: 'left', seen }),
      jana.post(routes.tasks.order.href({ key: 'spolek', number: '99' }), { _csrf }),
    ])
    assert.deepEqual(
      statuses.map(({ status }) => status),
      [400, 400, 400, 404],
    )
  })

  it('is not there on a filtered board, for an administrator outside the group or on a closed board', async () => {
    let isBoard = (page: string) => {
      assert.match(page, /<h1[^>]*>Spolek<\/h1>/)
      assert.doesNotMatch(page, /Ukončit řazení|Seřadit/)
    }
    let filtered = await pageOf(jana, `${BOARD}?order=backlog&solver=none`)
    isBoard(filtered)
    isBoard(await pageOf(jana, `${BOARD}?solver=none`))
    assert.doesNotMatch(await pageOf(jana, `${BOARD}?order=started`), /Ukončit řazení/)

    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
    await seedTasks(testApp.database, 'sefredakce', TASKS)
    let href = routes.board.href({ key: 'sefredakce' }) + orderSearch('backlog')
    assert.match(await pageOf(tomas, href), /Ukončit řazení/)
    assert.doesNotMatch(await pageOf(marie, href), /Ukončit řazení|Seřadit/)
    let refused = await marie.post(
      routes.tasks.order.href({ key: 'sefredakce', number: '1' }) + orderSearch('backlog'),
      {
        _csrf: await marie.csrfToken(routes.home.href()),
        direction: 'down',
        seen: seenOf(await pageOf(tomas, href)),
      },
    )
    assert.equal(refused.status, 404)
    assert.equal(namesOf(await pageOf(tomas, href)), 'Doména Samolepky Krabice')

    await marie.post(routes.settings.boards.close.href({ key: 'spolek' }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
    isBoard(await orderMode('backlog'))
  })
})
