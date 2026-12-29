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

let testApp: TestApp
let jana: TestBrowser
let marie: TestBrowser

function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 9, isReady: true, title, ...changes }
}

const READY = 1
const OTHER_READY = 2
const BACKLOG = 3
const DONE = 4
const CANCELLED = 5

const TASKS: readonly SeededTask[] = [
  task('Sehnat korektora', { steps: [{ by: 'jana', daysAgo: 3, move: 'take' }] }),
  task('Sehnat grafika'),
  task('Sehnat fotografa', { isReady: false }),
  task('Zaplatit hosting', { steps: workOf('jana', { done: 1, started: 2, taken: 3 }) }),
  task('Zajistit autobus', {
    steps: [{ by: 'marie', daysAgo: 1, move: { move: 'cancel', reason: null } }],
  }),
]

const REASON = 'Přidáno omylem dvakrát.'

function addressOf(number: number, key = 'spolek') {
  return { key, number: String(number) }
}

async function pageOf(browser: TestBrowser, href: string): Promise<string> {
  return (await textOf(browser.get(href))).replaceAll(NBSP, ' ')
}

/** The text a screen shows, for sentences whose words stand in elements of their own. */
function shown(page: string): string {
  return page.replaceAll(/<style[\s\S]*?<\/style>|<[^>]+>/g, '|').replaceAll(/\s*\|[|\s]*/g, '|')
}

async function remove(
  browser: TestBrowser,
  number: number,
  { key = 'spolek', reason = REASON, version = '1' } = {},
): Promise<Response> {
  return browser.post(routes.tasks.delete.href(addressOf(number, key)), {
    _csrf: await browser.csrfToken(routes.home.href()),
    outcome: reason,
    version,
  })
}

async function isThere(number: number, key = 'spolek'): Promise<boolean> {
  return (await marie.get(routes.tasks.show.href(addressOf(number, key)))).status === 200
}

describe('deleting a task (14d)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('delete-task')
    ;[jana, marie] = [testApp.browser(), testApp.browser()] as const
    await marie.signIn(MARIE)
    await jana.signIn(JANA)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
    await addBoard(marie, { group: 'redakce', key: 'redakce', name: 'Redakce' })
    for (let key of ['spolek', 'sefredakce', 'redakce']) {
      await seedTasks(testApp.database, key, TASKS)
    }
    await closeBoard('redakce')
  })

  afterEach(() => testApp.close())

  async function closeBoard(key: string): Promise<void> {
    await marie.post(routes.settings.boards.close.href({ key }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
  }

  it('is offered to an administrator behind a line of the menu, and to no member', async () => {
    let show = (browser: TestBrowser, number: number, key?: string) =>
      pageOf(browser, routes.tasks.show.href(addressOf(number, key)))
    let line = /"isSeparator":true/
    assert.match(await show(marie, READY), /Zrušit úkol…[\s\S]*Smazat úkol…/)
    assert.match(await show(marie, READY), line)
    /* Nothing else is in the menu of a task that is over. */
    for (let number of [DONE, CANCELLED]) {
      let page = await show(marie, number)
      assert.match(page, /Smazat úkol…/)
      assert.doesNotMatch(page, line)
    }
    for (let number of [READY, DONE, CANCELLED]) {
      assert.doesNotMatch(await show(jana, number), /Smazat úkol/)
    }
  })

  it('is all an administrator outside the group can do, and nothing on a closed board (13e)', async () => {
    let outside = await pageOf(marie, routes.tasks.show.href(addressOf(READY, 'sefredakce')))
    assert.match(outside, /<a[^>]*href="\/boards\/sefredakce\/tasks\/1\/delete"[^>]*>Smazat úkol…</)
    assert.doesNotMatch(outside, /Vezmu si to|Upravit|Další akce/)
    let closed = await pageOf(marie, routes.tasks.show.href(addressOf(READY, 'redakce')))
    assert.doesNotMatch(closed, /Smazat úkol/)
  })

  it('asks over the task’s page, saying what goes and what stays', async () => {
    let page = shown(await pageOf(marie, routes.tasks.askDelete.href(addressOf(READY))))
    assert.match(page, /Smazat úkol „Sehnat korektora“\?/)
    assert.match(page, /Úkol zmizí i s historií a nepůjde ho vrátit\./)
    assert.match(page, /Důvod uvidí v archivu každý, kdo vidí nástěnku\./)
    assert.match(page, /\|0 \/ 1 000\|/)
    assert.match(page, /\|Zpět\|/)
  })

  it('deletes the task and says so over the board, in the group and outside it', async () => {
    for (let key of ['spolek', 'sefredakce']) {
      let answer = await remove(marie, OTHER_READY, { key })
      assert.equal(answer.status, 303)
      assert.equal(answer.headers.get('location'), routes.board.href({ key }))
      let page = await pageOf(marie, routes.board.href({ key }))
      assert.match(page, /Úkol #2 byl smazán\./)
      assert.doesNotMatch(page, /Sehnat grafika/)
      assert.equal(await isThere(OTHER_READY, key), false)
    }
  })

  it('is there for an administrator alone', async () => {
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    let ask = routes.tasks.askDelete.href(addressOf(READY))
    /* Both are in the group of the board. A form is sent only by who has administered. */
    for (let browser of [jana, tomas]) {
      assert.equal((await browser.get(ask)).status, 404)
      let answer = await remove(browser, OTHER_READY)
      assert.equal(answer.headers.get('location'), routes.home.href())
      assert.match(await pageOf(browser, routes.home.href()), /Už nemáte oprávnění správce\./)
    }
    assert.equal(await isThere(OTHER_READY), true)
    let signedOut = await testApp.browser().get(ask)
    assert.match(signedOut.headers.get('location') ?? '', /^\/sign-in/)
  })

  it('is refused to everybody on a closed board, with the reason handed back', async () => {
    let address = addressOf(OTHER_READY, 'redakce')
    let asked = await marie.get(routes.tasks.askDelete.href(address))
    assert.equal(asked.headers.get('location'), routes.tasks.show.href(address))

    let refused = await remove(marie, OTHER_READY, { key: 'redakce' })
    assert.equal(refused.status, 409)
    let page = shown((await refused.text()).replaceAll(NBSP, ' '))
    assert.match(page, /Nástěnka je od [^|]+ zavřená\. Úkol se nesmazal\./)
    assert.match(page, /Váš neuložený důvod\|[^|]*Přidáno omylem dvakrát\./)
    assert.equal(await isThere(OTHER_READY, 'redakce'), true)
  })

  it('asks again without a reason, or for a shorter one, and keeps what was written', async () => {
    for (let [reason, error] of [
      [' \r\n ', 'Napište, proč úkol mažete.'],
      ['a'.repeat(1001), 'Zkraťte důvod na nejvýš 1 000 znaků.'],
    ] as const) {
      let answer = await remove(marie, OTHER_READY, { reason })
      assert.equal(answer.status, 400)
      let page = (await answer.text()).replaceAll(NBSP, ' ')
      assert.equal(shown(page).includes(`|${error}|`), true)
      assert.equal(page.includes(reason.trim()), true)
    }
    assert.equal(await isThere(OTHER_READY), true)
    assert.equal((await remove(marie, OTHER_READY, { reason: 'a'.repeat(1000) })).status, 303)
  })

  it('leaves a task somebody changed first, and hands the reason back (13g)', async () => {
    let answer = await remove(marie, READY, { version: '1' })
    assert.equal(answer.status, 409)
    let page = shown((await answer.text()).replaceAll(NBSP, ' '))
    assert.match(page, /Úkol se mezitím změnil/)
    assert.match(page, /Úkol se nesmazal\. Na stránce vidíte aktuální stav\./)
    assert.match(page, /Váš neuložený důvod\|[^|]*Přidáno omylem dvakrát\./)
    assert.equal(await isThere(READY), true)
    /* With nothing written there is nothing to hand back. */
    let empty = await remove(marie, READY, { reason: '', version: '1' })
    assert.equal(empty.status, 409)
    assert.doesNotMatch(await empty.text(), /Váš neuložený důvod/)
  })

  it('ends the same when it is sent twice', async () => {
    for (let sent of ['once', 'again']) {
      let answer = await remove(marie, OTHER_READY)
      assert.equal(answer.headers.get('location'), routes.board.href({ key: 'spolek' }))
      let page = await pageOf(marie, routes.board.href({ key: 'spolek' }))
      assert.equal(page.includes('Úkol #2 byl smazán.'), true, sent)
    }
    assert.equal((await remove(marie, 99)).status, 404)
    assert.equal((await marie.get(routes.tasks.askDelete.href(addressOf(OTHER_READY)))).status, 404)
  })

  it('says that another administrator deleted the task first', async () => {
    await marie.post(routes.settings.admins.add.href(), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
      email: JANA.email,
    })
    await remove(marie, OTHER_READY)
    let answer = await remove(jana, OTHER_READY)
    assert.equal(answer.headers.get('location'), routes.board.href({ key: 'spolek' }))
    let page = await pageOf(jana, routes.board.href({ key: 'spolek' }))
    assert.match(page, /Úkol #2 byl mezitím smazán\./)
  })

  it('leads a step on a deleted task back to the list it was made from (13g)', async () => {
    for (let number of [READY, BACKLOG]) {
      await remove(marie, number, { version: number === READY ? '2' : '1' })
    }
    let _csrf = await jana.csrfToken(routes.home.href())
    let toastAfter = async (path: string, fields: Record<string, string> | null) => {
      let answer = fields === null ? await jana.get(path) : await jana.post(path, fields)
      assert.equal(answer.status, 303, path)
      let href = answer.headers.get('location') ?? ''
      return [href, /Úkol [^<]* byl mezitím smazán\./.exec(await pageOf(jana, href))?.[0]]
    }
    let start = routes.tasks.start.href(addressOf(READY))
    assert.deepEqual(await toastAfter(`${start}?from=board&solver=me`, { _csrf, version: '2' }), [
      '/boards/spolek?solver=me',
      'Úkol #1 byl mezitím smazán.',
    ])
    assert.deepEqual(await toastAfter(`${start}?from=my`, { _csrf, version: '2' }), [
      '/my',
      'Úkol Spolek #1 byl mezitím smazán.',
    ])
    let finish = routes.tasks.askFinish.href(addressOf(READY))
    assert.deepEqual(await toastAfter(`${finish}?from=board`, null), [
      '/boards/spolek',
      'Úkol #1 byl mezitím smazán.',
    ])
    let order = routes.tasks.order.href(addressOf(BACKLOG))
    let [href, toast] = await toastAfter(`${order}?order=backlog`, { _csrf })
    assert.equal(href, '/boards/spolek?order=backlog')
    assert.equal(toast, 'Úkol #3 byl mezitím smazán.')
  })

  it('leaves nothing for a step from the task’s own page, or on a number no task had', async () => {
    await remove(marie, OTHER_READY)
    let _csrf = await jana.csrfToken(routes.home.href())
    let take = routes.tasks.take.href(addressOf(OTHER_READY))
    assert.equal((await jana.post(take, { _csrf })).status, 404)
    let never = `${routes.tasks.take.href(addressOf(99))}?from=board`
    assert.equal((await jana.post(never, { _csrf })).status, 404)
  })
})
