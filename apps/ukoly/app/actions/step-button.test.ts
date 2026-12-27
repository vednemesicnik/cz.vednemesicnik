import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { type SeededTask, seedTasks, workOf } from '../seed-tasks.server.ts'
import {
  addBoard,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../test-app.server.ts'

let testApp: TestApp
let jana: TestBrowser
let marie: TestBrowser
let tomas: TestBrowser

const BOARD = routes.board.href({ key: 'spolek' })
const FREE = 2
const TAKEN = 3
const STARTED = 4

function hrefOf(move: 'askFinish' | 'finish' | 'show' | 'start' | 'take', number: number): string {
  return routes.tasks[move].href({ key: 'spolek', number: String(number) })
}

function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 9, isReady: true, title, ...changes }
}

const TASKS: readonly SeededTask[] = [
  task('V zásobníku', { isReady: false }),
  task('Volný'),
  task('Vzatý', { steps: [{ by: 'jana', daysAgo: 3, move: 'take' }] }),
  task('Začatý', { steps: workOf('jana', { started: 2, taken: 3 }) }),
  task('Hotový', { steps: workOf('jana', { done: 1, started: 2, taken: 3 }) }),
]

async function pageOf(browser: TestBrowser, href: string): Promise<string> {
  return (await textOf(browser.get(href))).replaceAll(NBSP, ' ').replaceAll('&amp;', '&')
}

/** What the cards of a board offer: where each button leads and all it says. */
async function stepsOf(browser: TestBrowser, href: string): Promise<string[]> {
  let main = /<main[\s\S]*<\/main>/.exec(await pageOf(browser, href))?.[0] ?? ''
  return [...main.matchAll(/<div data-task-card-actions[^>]*>([\s\S]*?)<\/div>/g)].map(
    ([, step]) => {
      let address = /(?:action|href)="([^"]+)"/.exec(step!)?.[1] ?? ''
      let name = step!.replaceAll(/<style[\s\S]*?<\/style>|<[^>]+>/g, '').trim()
      return `${name} → ${address}`
    },
  )
}

async function send(
  browser: TestBrowser,
  href: string,
  fields: Record<string, string>,
): Promise<Response> {
  return browser.post(href, { _csrf: await browser.csrfToken(routes.home.href()), ...fields })
}

/** The version the card's form or the dialog's sends. */
function versionOf(page: string): string {
  let field = /<input(?=[^>]*name="version")[^>]*>/.exec(page)?.[0] ?? ''
  return /value="(\d+)"/.exec(field)?.[1] ?? ''
}

describe('the step a card offers (11b)', () => {
  before(async () => {
    testApp = await startTestApp('step-button')
    ;[jana, marie, tomas] = [testApp.browser(), testApp.browser(), testApp.browser()] as const
    await marie.signIn(MARIE)
    await jana.signIn(JANA)
    await tomas.signIn(TOMAS)
    for (let [key, group, name] of [
      ['spolek', 'vsichni', 'Spolek'],
      ['sefredakce', 'sefredaktorstvo', 'Šéfredakce'],
      ['archiv', 'redakce', 'Archiv'],
    ] as const) {
      await addBoard(marie, { group, key, name })
      await seedTasks(testApp.database, key, TASKS)
    }
    await marie.post(routes.settings.boards.close.href({ key: 'archiv' }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
  })

  after(() => testApp.close())

  it('is the next one of whoever looks, named with the task', async () => {
    assert.deepEqual(await stepsOf(jana, BOARD), [
      `Vezmu si to: Volný → ${hrefOf('take', FREE)}?from=board`,
      `Začít: Vzatý → ${hrefOf('start', TAKEN)}?from=board`,
      `Hotovo: Začatý → ${hrefOf('askFinish', STARTED)}?from=board`,
    ])
    assert.deepEqual(await stepsOf(tomas, BOARD), [
      `Vezmu si to: Volný → ${hrefOf('take', FREE)}?from=board`,
    ])
  })

  it('is on no card of a closed board, nor for an administrator outside the group', async () => {
    assert.deepEqual(await stepsOf(jana, routes.board.href({ key: 'archiv' })), [])
    assert.deepEqual(await stepsOf(marie, routes.board.href({ key: 'sefredakce' })), [])
  })

  it('asks for the result over the board with its filter, and returns there (11c)', async () => {
    let filtered = `${BOARD}?solver=me`
    let finish = `${hrefOf('askFinish', STARTED)}?from=board&solver=me`
    assert.ok((await stepsOf(jana, filtered)).includes(`Hotovo: Začatý → ${finish}`))

    let dialog = await pageOf(jana, finish)
    assert.match(dialog, /<h1[^>]*>Spolek</)
    assert.match(dialog, /Hotovo: Začatý/)
    assert.match(dialog, /inert/)
    assert.match(dialog, /Moje/)
    assert.ok(dialog.includes(`action="${finish}"`))
    let back = /<a (?=[^>]*data-dialog-cancel)[^>]*>/.exec(dialog)?.[0] ?? ''
    assert.ok(back.includes(`href="${filtered}"`))

    let version = versionOf(dialog.slice(dialog.indexOf('data-dialog=""')))
    let tooLong = await send(jana, finish, { outcome: 'x'.repeat(1001), version })
    assert.equal(tooLong.status, 400)
    let refused = await tooLong.text()
    assert.match(refused, /<h1[^>]*>Spolek</)
    assert.match(refused, /x{1001}/)

    let sent = await send(jana, finish, { outcome: 'Hotovo.', version })
    assert.equal(sent.status, 303)
    assert.equal(sent.headers.get('location'), filtered)
    assert.match(await pageOf(jana, filtered), /Úkol #4 je označený jako hotový\./)

    let again = await jana.get(finish)
    assert.equal(again.headers.get('location'), hrefOf('show', STARTED))
    assert.doesNotMatch(await pageOf(jana, hrefOf('show', STARTED)), /se mezitím změnil/)
  })

  it('leads to the task when it changed first, which says why (13g)', async () => {
    let page = await pageOf(jana, BOARD)
    let version = versionOf(page.slice(page.indexOf(hrefOf('start', TAKEN))))
    await send(jana, `${hrefOf('show', TAKEN)}/let-go`, {})
    await send(jana, hrefOf('take', TAKEN), {})
    let late = await send(jana, `${hrefOf('start', TAKEN)}?from=board&solver=me`, { version })
    assert.equal(late.status, 303)
    assert.equal(late.headers.get('location'), hrefOf('show', TAKEN))
    assert.match(await pageOf(jana, hrefOf('show', TAKEN)), /Úkol se mezitím změnil/)

    let written = await send(jana, `${hrefOf('finish', TAKEN)}?from=board`, {
      outcome: 'Napsaný výsledek.',
      version,
    })
    assert.equal(written.status, 409)
    assert.match(await written.text(), /Napsaný výsledek\./)

    let stale = await jana.get(`${hrefOf('askFinish', TAKEN)}?from=board`)
    assert.equal(stale.headers.get('location'), hrefOf('show', TAKEN))
    assert.match(await pageOf(jana, hrefOf('show', TAKEN)), /Úkol se mezitím změnil/)
  })

  it('returns to the board as it was, whoever it was filtered by', async () => {
    for (let [query, back] of [
      ['?from=board', ''],
      ['?from=board&solver=none', '?solver=none'],
      ['?from=board&solver=me', '?solver=me'],
      ['', null],
    ] as const) {
      let answer = await send(tomas, hrefOf('take', FREE) + query, {})
      let expected = back === null ? hrefOf('show', FREE) : BOARD + back
      assert.equal(answer.headers.get('location'), expected)
    }
    assert.match(await pageOf(tomas, BOARD), /Úkol #2 už řešíte\./)
    let mine = await stepsOf(tomas, `${BOARD}?solver=me`)
    assert.deepEqual(mine, [`Začít: Volný → ${hrefOf('start', FREE)}?from=board&solver=me`])
  })
})
