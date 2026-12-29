import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, before, describe, it } from 'remix/test'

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
let tomas: TestBrowser

const BOARD = routes.board.href({ key: 'spolek' })

function hrefOf(move: 'show' | Move, number: number, key = 'spolek'): string {
  return routes.tasks[move].href({ key, number: String(number) })
}

function plain(page: string): string {
  return page.replaceAll(NBSP, ' ')
}

async function pageOf(browser: TestBrowser, href: string): Promise<string> {
  return plain(await textOf(browser.get(href)))
}

function versionOf(page: string): string {
  return /name="version"[^>]*value="(\d+)"|value="(\d+)"[^>]*name="version"/
    .exec(page)
    ?.slice(1)
    .find(Boolean) as string
}

/** The names of the page's buttons in their order, those of `⋯` after a bar. */
function buttonsOf(page: string): string {
  let main = (/<main[\s\S]*<\/main>/.exec(page)?.[0] ?? '').replaceAll(
    /<style[\s\S]*?<\/style>/g,
    '',
  )
  let names = [...main.matchAll(/<(a|button|summary)\b[^>]*>([\s\S]*?)<\/\1>/g)]
    .map(([, , name]) => name!.replaceAll(/<[^>]+>/g, '').trim())
    .filter((name) => /^(⋯|Do sl|Hot|Obn|Pus|Pře|Upr|Vez|Vrá|Zač|Zno|Zru)/.test(name))
  return names.join(' · ')
}

/** Sends a move on the version its form or its dialog has now, or the one given. */
async function send(
  browser: TestBrowser,
  move: Move,
  number: number,
  fields: Record<string, string> = {},
): Promise<Response> {
  let version = versionOf(await pageOf(browser, hrefOf('show', number))) ?? ''
  return browser.post(hrefOf(move, number), {
    _csrf: await browser.csrfToken(routes.home.href()),
    version,
    ...fields,
  })
}

/** Sends a move and reads the toast of the page it leads to. */
async function toastOf(
  browser: TestBrowser,
  move: Move,
  number: number,
  fields: Record<string, string> = {},
): Promise<string> {
  let answer = await send(browser, move, number, fields)
  assert.equal(answer.status, 303)
  let href = answer.headers.get('location') ?? ''
  assert.equal(href, move === 'cancel' ? BOARD : hrefOf('show', number))
  let page = await pageOf(browser, href)
  return /(?:Teď řešíte úkol|Úkol) #\d+[^<]*\./.exec(page)?.[0] ?? ''
}

function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 9, title, ...changes }
}

const BACKLOG = 1
const READY = 2
const TAKEN = 3
const STARTED = 4
const DONE = 5
const CANCELLED = 6

const TASKS: readonly SeededTask[] = [
  task('V zásobníku'),
  task('Volný', { isReady: true }),
  task('Vzatý', { isReady: true, steps: [{ by: 'jana', daysAgo: 3, move: 'take' }] }),
  task('Začatý', { isReady: true, steps: workOf('jana', { started: 2, taken: 3 }) }),
  task('Hotový', { isReady: true, steps: workOf('jana', { done: 1, started: 2, taken: 3 }) }),
  task('Zrušený', {
    steps: [{ by: 'marie', daysAgo: 1, move: { move: 'cancel', reason: null } }],
  }),
]

describe('a move of a task', () => {
  before(async () => {
    testApp = await startTestApp('move-task')
    ;[jana, marie, tomas] = [testApp.browser(), testApp.browser(), testApp.browser()] as const
    await marie.signIn(MARIE)
    await jana.signIn(JANA)
    await tomas.signIn(TOMAS)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
    await addBoard(marie, { group: 'redakce', key: 'archiv', name: 'Archiv' })
    for (let key of ['spolek', 'sefredakce', 'archiv']) {
      await seedTasks(testApp.database, key, TASKS)
    }
    await marie.post(routes.settings.boards.close.href({ key: 'archiv' }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
  })

  after(() => testApp.close())

  it('is offered by the state of the task and by who looks (13b)', async () => {
    let offered = async (browser: TestBrowser, number: number, key = 'spolek') =>
      buttonsOf(await pageOf(browser, hrefOf('show', number, key)))

    assert.equal(
      await offered(tomas, BACKLOG),
      'Vezmu si to · Do sloupce K řešení · Upravit · ⋯ · Zrušit úkol…',
    )
    assert.equal(
      await offered(tomas, TAKEN),
      'Vezmu si to · Upravit · ⋯ · Vrátit do zásobníku… · Zrušit úkol…',
    )
    assert.equal(
      await offered(jana, TAKEN),
      'Začít · Upravit · ⋯ · Vrátit do zásobníku… · Zrušit úkol… · Pustím to',
    )
    assert.equal(await offered(tomas, STARTED), 'Vezmu si to · Upravit · ⋯ · Zrušit úkol…')
    assert.equal(
      await offered(jana, STARTED),
      'Hotovo · Přestat · Upravit · ⋯ · Zrušit úkol… · Pustím to',
    )
    assert.equal(await offered(jana, DONE), 'Znovu otevřít · Upravit')
    assert.equal(await offered(jana, CANCELLED), 'Obnovit')
    /* An administrator outside the group, and everybody on a closed board. */
    assert.equal(await offered(marie, READY, 'sefredakce'), '')
    for (let number of [BACKLOG, TAKEN, STARTED, DONE, CANCELLED]) {
      assert.equal(await offered(jana, number, 'archiv'), '')
    }
  })

  it('goes from the backlog to done and back, each step with its toast', async () => {
    await seedTasks(testApp.database, 'spolek', [task('Celá cesta')])
    let number = 7
    assert.equal(await toastOf(jana, 'ready', number), 'Úkol #7 je na konci sloupce K řešení.')
    /* Nobody solves it yet, so its way back to the backlog asks nothing. */
    assert.equal(
      buttonsOf(await pageOf(jana, hrefOf('show', number))),
      'Vezmu si to · Upravit · ⋯ · Vrátit do zásobníku · Zrušit úkol…',
    )
    assert.equal(await toastOf(jana, 'take', number), 'Teď řešíte úkol #7.')
    assert.equal(await toastOf(jana, 'take', number), 'Úkol #7 už řešíte.')
    assert.equal(await toastOf(tomas, 'take', number), 'Teď řešíte úkol #7.')
    assert.equal(await toastOf(jana, 'start', number), 'Úkol #7 je rozpracovaný.')
    assert.equal(
      await toastOf(jana, 'stop', number),
      'Úkol #7 je zpět ve sloupci K řešení a všichni ho dál řešíte.',
    )
    assert.equal(await toastOf(tomas, 'letGo', number), 'Úkol #7 už neřešíte.')
    assert.equal(await toastOf(jana, 'start', number), 'Úkol #7 je rozpracovaný.')
    let result = { outcome: ' Zaplaceno na rok. ' }
    assert.equal(await toastOf(jana, 'finish', number, result), 'Úkol #7 je označený jako hotový.')
    assert.match(await pageOf(tomas, hrefOf('show', number)), />Zaplaceno na rok\.</)
    assert.equal(await toastOf(tomas, 'reopen', number), 'Úkol #7 je znovu otevřený.')
    assert.equal(await toastOf(jana, 'start', number), 'Úkol #7 je rozpracovaný.')
    assert.equal(
      await toastOf(jana, 'letGo', number),
      'Úkol #7 už neřešíte a je zpět ve sloupci K řešení.',
    )
    assert.equal(await toastOf(tomas, 'backlog', number), 'Úkol #7 je zpět na začátku zásobníku.')
  })

  it('is cancelled to the board, whose toast brings the task back', async () => {
    let answer = await send(tomas, 'cancel', READY, { outcome: 'Končíme s ní.' })
    assert.equal(answer.headers.get('location'), BOARD)
    let board = await pageOf(tomas, BOARD)
    assert.match(board, /Úkol #2 je zrušený\./)
    let action = /<form[^>]*action="([^"]*\/restore\?version=\d+)"/.exec(board)?.[1] ?? ''
    assert.match(await pageOf(tomas, hrefOf('show', READY)), /Důvod zrušení[\s\S]*Končíme s ní\./)

    let restored = await tomas.post(action, { _csrf: await tomas.csrfToken(BOARD) })
    assert.equal(restored.headers.get('location'), hrefOf('show', READY))
    assert.match(await pageOf(tomas, hrefOf('show', READY)), /Úkol #2 je na začátku zásobníku\./)
    /* The toast of another tab, once the task was changed again. */
    await send(tomas, 'ready', READY)
    let late = await tomas.post(action, { _csrf: await tomas.csrfToken(BOARD) })
    assert.equal(late.status, 303)
    assert.match(await pageOf(tomas, hrefOf('show', READY)), /Úkol se mezitím změnil/)
  })

  it('asks in a dialog over the task, the focus on the way back', async () => {
    let finish = await pageOf(jana, hrefOf('askFinish', STARTED))
    assert.match(finish, /Hotovo: Začatý/)
    assert.match(finish, /inert/)
    assert.match(finish, /<a (?=[^>]*autofocus)(?=[^>]*data-dialog-cancel)[^>]*>Zpět</)
    assert.match(finish, /0 \/ 1 000/)

    let cancel = await pageOf(jana, hrefOf('askCancel', STARTED))
    assert.match(cancel, /Zrušit úkol „Začatý“\?/)
    assert.match(cancel, /ale bude bez řešitelů\./)
    assert.match(cancel, /Teď řeší: <b>Vy<\/b>/)
    assert.match(await pageOf(jana, hrefOf('askCancel', BACKLOG)), /Můžete ho obnovit\.</)

    let backlog = await pageOf(tomas, hrefOf('askBacklog', TAKEN))
    assert.match(backlog, /Vrátit úkol „Vzatý“ do zásobníku\?/)
    assert.match(backlog, /Teď řeší: <b>Jana Nováková<\/b>/)
  })

  it('leads from a question the task does not take to the task', async () => {
    for (let [browser, move, number] of [
      [tomas, 'askFinish', STARTED],
      [jana, 'askFinish', TAKEN],
      [jana, 'askCancel', DONE],
      [jana, 'askBacklog', READY],
      [jana, 'askBacklog', STARTED],
    ] as const) {
      let answer = await browser.get(hrefOf(move, number))
      assert.equal(answer.headers.get('location'), hrefOf('show', number), `${move} ${number}`)
    }
    let closed = await jana.get(hrefOf('askFinish', STARTED, 'archiv'))
    assert.equal(closed.headers.get('location'), hrefOf('show', STARTED, 'archiv'))
  })

  it('gives a text that is too long back in its dialog', async () => {
    let answer = await send(jana, 'finish', STARTED, { outcome: 'a'.repeat(1001), version: '3' })
    assert.equal(answer.status, 400)
    let page = plain(await answer.text())
    assert.match(page, /Zkraťte výsledek na nejvýš 1 000 znaků\./)
    assert.match(page, /<textarea (?=[^>]*autofocus)[^>]*>a{1001}</)
    assert.match(page, /1 001 \/ 1 000/)
    assert.equal(versionOf(page.slice(page.lastIndexOf('<form'))), '3')
  })

  it('is refused on an older version, and the task’s page says once what happened', async () => {
    let answer = await send(jana, 'stop', STARTED, { version: '2' })
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('location'), hrefOf('show', STARTED))
    let page = await pageOf(jana, hrefOf('show', STARTED))
    assert.match(page, /Úkol se mezitím změnil/)
    assert.match(page, /Začato · Jana Nováková/)
    assert.match(page, /Změna se neuložila\. Na stránce vidíte aktuální stav\./)
    assert.doesNotMatch(await pageOf(jana, hrefOf('show', STARTED)), /mezitím změnil/)
  })

  it('hands back what was written when somebody was first', async () => {
    let answer = await send(jana, 'finish', STARTED, { outcome: 'Má <práce>.', version: '2' })
    assert.equal(answer.status, 409)
    let page = plain(await answer.text())
    assert.match(page, /Úkol se mezitím změnil/)
    assert.match(page, />Váš neuložený výsledek<\/span><\/summary>[\s\S]*Má &lt;práce&gt;\./)
    assert.match(page, /Rozpracováno/)
    assert.doesNotMatch(page, /data-dialog-cancel/)
  })

  it('hands back a text that is too long as well when somebody was first', async () => {
    let tooLong = 'a'.repeat(1001)
    let answer = await send(jana, 'finish', STARTED, { outcome: tooLong, version: '2' })
    assert.equal(answer.status, 409)
    let page = plain(await answer.text())
    assert.match(page, /Úkol se mezitím změnil/)
    assert.match(page, /Váš neuložený výsledek<\/span><\/summary>[\s\S]*a{1001}/)
    assert.doesNotMatch(page, /Zkraťte|data-dialog-cancel/)
  })

  it('is refused to somebody whose task it is not', async () => {
    for (let move of ['start', 'stop', 'finish'] as const) {
      let number = move === 'start' ? TAKEN : STARTED
      assert.equal((await send(tomas, move, number)).status, 303)
      assert.match(await pageOf(tomas, hrefOf('show', number)), /mezitím změnil/, move)
    }
  })

  it('is refused on a closed board, which says since when', async () => {
    let _csrf = await jana.csrfToken(routes.home.href())
    let taken = await jana.post(hrefOf('take', READY, 'archiv'), { _csrf })
    assert.equal(taken.headers.get('location'), hrefOf('show', READY, 'archiv'))
    let page = await pageOf(jana, hrefOf('show', READY, 'archiv'))
    assert.match(page, /Nástěnka je od dnešních \d+:\d\d zavřená\. Změny se neuložily\./)

    let finished = await jana.post(hrefOf('finish', STARTED, 'archiv'), {
      _csrf,
      outcome: 'Má práce.',
      version: '4',
    })
    assert.equal(finished.status, 409)
    assert.match(plain(await finished.text()), /zavřená\. Změny se neuložily\.[\s\S]*Má práce\./)
  })

  it('is not for an administrator outside the group', async () => {
    let _csrf = await marie.csrfToken(routes.home.href())
    for (let move of ['take', 'ready', 'cancel', 'finish'] as const) {
      let answer = await marie.post(hrefOf(move, BACKLOG, 'sefredakce'), { _csrf, version: '1' })
      assert.equal(answer.status, 404, move)
    }
    assert.equal((await marie.get(hrefOf('askCancel', BACKLOG, 'sefredakce'))).status, 404)
    assert.equal((await jana.post(hrefOf('take', 99), { _csrf: '' })).status >= 400, true)
  })
})

describe('a move while the group cannot be checked', () => {
  before(async () => {
    testApp = await startTestApp('move-task-unsure')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
    await seedTasks(testApp.database, 'spolek', TASKS)
  })

  after(() => testApp.close())

  it('can be sent again, with what was written and without the name of the board', async () => {
    testApp.membership.setMode('unavailable')
    tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    let _csrf = await tomas.csrfToken(routes.home.href())
    let taken = await tomas.post(hrefOf('take', BACKLOG), { _csrf })
    assert.equal(taken.status, 409)
    let page = plain(await taken.text())
    assert.match(page, /Členství teď nelze ověřit/)
    assert.doesNotMatch(page, /Spolek|V zásobníku|neuložený/)
    assert.match(page, new RegExp(`<form[^>]*action="${hrefOf('take', BACKLOG)}\\?retry=1"`))

    let finished = await tomas.post(hrefOf('finish', STARTED), {
      _csrf,
      outcome: 'Má práce.',
      version: '3',
    })
    assert.match(plain(await finished.text()), /Váš neuložený výsledek[\s\S]*Má práce\./)
  })
})
