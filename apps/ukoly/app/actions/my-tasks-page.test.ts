import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, before, describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { type SeededTask, seedTasks, workOf } from '../seed-tasks.server.ts'
import {
  addBoard,
  EVA,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../test-app.server.ts'

let testApp: TestApp

const MY = routes.my.href()
const VSICHNI = 'vsichni@vednemesicnik.test'
const WEB = 'web@vednemesicnik.test'

function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 40, isReady: true, title, ...changes }
}

const SPOLEK_TASKS: readonly SeededTask[] = [
  task('Vzatý bez termínu', { steps: [{ by: 'jana', daysAgo: 30, move: 'take' }] }),
  task('Začatý s termínem', {
    dueInDays: 5,
    steps: [
      { by: 'eliska', daysAgo: 6, move: 'take' },
      ...workOf('jana', { started: 2, taken: 3 }),
    ],
  }),
  task('Volný'),
  task('Hotový', { steps: workOf('jana', { done: 1, started: 2, taken: 3 }) }),
]

const WEB_TASKS: readonly SeededTask[] = [
  task('Začatý bez termínu', { steps: workOf('jana', { started: 2, taken: 3 }) }),
  task('Po termínu', { dueInDays: -2, steps: [{ by: 'jana', daysAgo: 4, move: 'take' }] }),
]

/** Marie has a task on Šéfredakce, whose group she is not in. */
const SEFREDAKCE_TASKS: readonly SeededTask[] = [
  task('Cizí nástěnka', { steps: workOf('marie', { started: 2, taken: 3 }) }),
]

/** Two boards of Jana's with her tasks, one of another group and a closed one with a task of hers. */
async function start(): Promise<void> {
  testApp = await startTestApp('my-tasks')
  let marie = await signedIn(MARIE)
  for (let [key, group, name, tasks] of [
    ['spolek', 'vsichni', 'Spolek', SPOLEK_TASKS],
    ['web', 'web', 'Web', WEB_TASKS],
    ['sefredakce', 'sefredaktorstvo', 'Šéfredakce', SEFREDAKCE_TASKS],
    ['archiv', 'redakce', 'Archiv', SPOLEK_TASKS],
  ] as const) {
    await addBoard(marie, { group, key, name })
    await seedTasks(testApp.database, key, tasks)
  }
  await marie.post(routes.settings.boards.close.href({ key: 'archiv' }), {
    _csrf: await marie.csrfToken(routes.settings.index.href()),
  })
}

async function signedIn(account: FakeAccount): Promise<TestBrowser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

async function pageOf(browser: TestBrowser, href: string): Promise<string> {
  return (await textOf(browser.get(href))).replaceAll(NBSP, ' ').replaceAll('&amp;', '&')
}

function mainOf(page: string): string {
  return /<main[\s\S]*<\/main>/.exec(page)?.[0] ?? ''
}

/** Each card of the list as a line of its words, then where its button leads. */
function cardsOf(page: string): string[] {
  return [...mainOf(page).matchAll(/<li[^>]*data-queue-item=""[\s\S]*?<\/li>/g)].map(([card]) => {
    let step = card.slice(card.indexOf('data-queue-item-actions'))
    let address = /(?:action|href)="([^"]+)"/.exec(step)?.[1] ?? ''
    let words = card.replaceAll(/<[^>]+>/g, '|').replaceAll(/\s*\|[\s|]*/g, '|')
    return `${words} → ${address}`
  })
}

function titlesOf(page: string): string[] {
  return cardsOf(page).map((card) => card.split('|')[2]!)
}

/** The number beside _Moje úkoly_ in the panel; `0` where there is none. */
function countOf(page: string): number {
  let item = /<a(?=[^>]*href="\/my")[^>]*data-count="(\d+)"/.exec(page)
  return Number(item?.[1] ?? Number.NaN)
}

async function send(
  browser: TestBrowser,
  href: string,
  fields: Record<string, string>,
): Promise<Response> {
  return browser.post(href, { _csrf: await browser.csrfToken(routes.home.href()), ...fields })
}

function versionOf(page: string): string {
  let field = /<input(?=[^>]*name="version")[^>]*>/.exec(page)?.[0] ?? ''
  return /value="(\d+)"/.exec(field)?.[1] ?? ''
}

function hrefOf(
  move: 'askFinish' | 'letGo' | 'show' | 'start' | 'take',
  key: string,
  number: number,
): string {
  return routes.tasks[move].href({ key, number: String(number) })
}

const ORDERED = ['Po termínu', 'Začatý s termínem', 'Začatý bez termínu', 'Vzatý bez termínu']

describe('Moje úkoly (16a)', () => {
  before(start)
  after(() => testApp.close())

  it('lists what the person solves across their open boards, each with its step', async () => {
    let page = await pageOf(await signedIn(JANA), MY)
    let cards = cardsOf(page)
    assert.deepEqual(titlesOf(page), ORDERED)
    assert.match(cards[0]!, /^\|Web · #2\|Po termínu\|do .* · po termínu\|.*\|·\|řešíte od /)
    assert.match(
      cards[0]!,
      /\|K řešení\|Začít\|: Po termínu\| → \/boards\/web\/tasks\/2\/start\?from=my$/,
    )
    assert.match(cards[1]!, /další řešitel: Eliška Procházková\|Rozpracováno\|Hotovo\|/)
    assert.match(cards[1]!, / → \/boards\/spolek\/tasks\/2\/finish\?from=my$/)
    assert.match(
      cards[2]!,
      /^\|Web · #1\|Začatý bez termínu\|bez termínu\|bez termínu\|Rozpracováno/,
    )
  })

  it('is counted in the panel by the same number on every page', async () => {
    let jana = await signedIn(JANA)
    for (let href of [
      MY,
      routes.home.href(),
      routes.board.href({ key: 'spolek' }),
      routes.board.href({ key: 'archiv' }),
      hrefOf('show', 'spolek', 1),
      routes.tasks.add.href({ key: 'spolek' }),
      `${hrefOf('askFinish', 'spolek', 2)}?from=my`,
    ]) {
      assert.equal(countOf(await pageOf(jana, href)), ORDERED.length, href)
    }
    let marie = await signedIn(MARIE)
    assert.equal(countOf(await pageOf(marie, routes.settings.index.href())), 0)
  })

  it('has nothing of a board an administrator only reads', async () => {
    let marie = await signedIn(MARIE)
    assert.match(await pageOf(marie, routes.board.href({ key: 'sefredakce' })), /Cizí nástěnka/)
    let page = await pageOf(marie, MY)
    assert.deepEqual(cardsOf(page), [])
    assert.doesNotMatch(mainOf(page), /Šéfredakce/)
  })

  it('leads to the free tasks of each open board when there is nothing to do (16b)', async () => {
    let main = mainOf(await pageOf(await signedIn(TOMAS), MY))
    assert.match(main, /Nemáte žádné nehotové úkoly/)
    assert.match(main, /Volné úkoly hledejte ve sloupci K řešení\./)
    let links = [...main.matchAll(/href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(
      ([, href, name]) => `${name} → ${href}`,
    )
    assert.deepEqual(links, [
      'Spolek → /boards/spolek?solver=none',
      'Šéfredakce → /boards/sefredakce?solver=none',
    ])
  })

  it('tells somebody in no group whom to write to (10b)', async () => {
    let page = await pageOf(await signedIn(EVA), MY)
    assert.match(mainOf(page), /Nemáte žádnou nástěnku/)
    assert.equal(countOf(page), 0)
  })
})

describe('a step from Moje úkoly', () => {
  before(start)
  after(() => testApp.close())

  it('returns to the list, whose count follows it', async () => {
    let jana = await signedIn(JANA)
    let start = `${hrefOf('start', 'spolek', 1)}?from=my`
    let list = await pageOf(jana, MY)
    let version = versionOf(list.slice(list.indexOf(start)))
    let started = await send(jana, start, { version })
    assert.equal(started.status, 303)
    assert.equal(started.headers.get('location'), MY)
    assert.match(await pageOf(jana, MY), /Úkol #1 je rozpracovaný\./)

    let finish = `${hrefOf('askFinish', 'spolek', 2)}?from=my`
    let dialog = await pageOf(jana, finish)
    assert.match(dialog, /<h1[^>]*>Moje úkoly</)
    assert.match(dialog, /Hotovo: Začatý s termínem/)
    assert.match(dialog, /inert/)
    assert.ok(dialog.includes(`action="${finish}"`))
    let back = /<a (?=[^>]*data-dialog-cancel)[^>]*>/.exec(dialog)?.[0] ?? ''
    assert.ok(back.includes(`href="${MY}"`))

    let dialogVersion = versionOf(dialog.slice(dialog.indexOf('data-dialog=""')))
    let tooLong = await send(jana, finish, { outcome: 'x'.repeat(1001), version: dialogVersion })
    assert.equal(tooLong.status, 400)
    let refused = await tooLong.text()
    assert.match(refused, /<h1[^>]*>Moje úkoly</)
    assert.match(refused, /x{1001}/)

    let done = await send(jana, finish, { outcome: '', version: dialogVersion })
    assert.equal(done.headers.get('location'), MY)
    let after = await pageOf(jana, MY)
    assert.equal(titlesOf(after).includes('Začatý s termínem'), false)
    assert.equal(countOf(after), ORDERED.length - 1)
  })

  it('leads to the task when it changed first, which says why (13g)', async () => {
    let jana = await signedIn(JANA)
    let start = `${hrefOf('start', 'web', 2)}?from=my`
    let list = await pageOf(jana, MY)
    let version = versionOf(list.slice(list.indexOf(start)))
    await send(jana, hrefOf('letGo', 'web', 2), {})
    let late = await send(jana, start, { version })
    assert.equal(late.headers.get('location'), hrefOf('show', 'web', 2))
    assert.match(await pageOf(jana, hrefOf('show', 'web', 2)), /Úkol se mezitím změnil/)
  })
})

describe('Moje úkoly while the groups change', () => {
  before(start)
  after(() => testApp.close())

  /** The page of somebody whose groups the script answers about so from their first request. */
  async function pageWhile(change: () => void, account: FakeAccount = JANA): Promise<string> {
    await testApp.close()
    await start()
    change()
    return pageOf(await signedIn(account), MY)
  }

  it('has nothing of a board whose group the person has left', async () => {
    let page = await pageWhile(() => testApp.membership.setMembers(WEB, []))
    assert.deepEqual(titlesOf(page), ['Začatý s termínem', 'Vzatý bez termínu'])
    assert.equal(countOf(page), 2)
    assert.doesNotMatch(page, /mohou chybět/)
  })

  it('says some may be missing over those of the groups it could check (10c)', async () => {
    let page = await pageWhile(() => testApp.membership.setGroupMode(WEB, 'unavailable'))
    assert.match(page, /Některé úkoly mohou chybět/)
    assert.match(page, /href="\/my\?retry=1"/)
    assert.deepEqual(titlesOf(page), ['Začatý s termínem', 'Vzatý bez termínu'])
    assert.equal(countOf(page), 2)
  })

  it('never says that the person has none', async () => {
    let page = await pageWhile(() => testApp.membership.setGroupMode(VSICHNI, 'unavailable'), TOMAS)
    assert.match(page, /Některé úkoly mohou chybět/)
    assert.doesNotMatch(page, /Nemáte žádn/)
  })
})
