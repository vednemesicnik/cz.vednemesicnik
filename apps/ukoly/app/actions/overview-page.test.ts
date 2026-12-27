import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import type { FakeAccount } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, before, describe, it } from 'remix/test'

import { shortDeadlineText, weekdayDeadlineText } from '../domain/deadline.ts'
import { now, pragueDay } from '../domain/time.ts'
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

const HOME = routes.home.href()

function task(title: string, changes: Partial<SeededTask> = {}): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 40, isReady: true, title, ...changes }
}

const SPOLEK_TASKS: readonly SeededTask[] = [
  task('Začatý bez termínu', { steps: workOf('jana', { started: 2, taken: 3 }) }),
  task('Vzatý', { steps: [{ by: 'jana', daysAgo: 4, move: 'take' }] }),
  task('Volný'),
  task('V zásobníku', { isReady: false }),
  task('Tomášův', { steps: [{ by: 'tomas', daysAgo: 4, move: 'take' }] }),
]

const WEB_TASKS: readonly SeededTask[] = [
  task('Po termínu', { dueInDays: -2, steps: workOf('jana', { started: 2, taken: 3 }) }),
]

async function signedIn(account: FakeAccount): Promise<TestBrowser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** The content of the overview, without the panel. */
async function mainFor(account: FakeAccount): Promise<string> {
  let page = await textOf((await signedIn(account)).get(HOME))
  return (/<main[\s\S]*<\/main>/.exec(page)?.[0] ?? '').replaceAll(NBSP, ' ')
}

/** Each row of a list as its words, then where it leads. */
function rowsUnder(main: string, titleId: string): string[] {
  let list = new RegExp(`<ul aria-labelledby="${titleId}"[\\s\\S]*?</ul>`).exec(main)?.[0] ?? ''
  return [...list.matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(
    ([, href, row]) =>
      `${row!.replaceAll(/<\/?span[^>]*>/g, '|').replaceAll(/\|+/g, '|')} → ${href}`,
  )
}

describe('the overview (10d)', () => {
  before(async () => {
    testApp = await startTestApp('overview')
    let marie = await signedIn(MARIE)
    for (let [key, group, name, tasks] of [
      ['spolek', 'vsichni', 'Spolek', SPOLEK_TASKS],
      ['web', 'web', 'Web', WEB_TASKS],
      ['archiv', 'redakce', 'Archiv', SPOLEK_TASKS],
    ] as const) {
      await addBoard(marie, { group, key, name })
      await seedTasks(testApp.database, key, tasks)
    }
    await marie.post(routes.settings.boards.close.href({ key: 'archiv' }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
  })
  after(() => testApp.close())

  it('lists what the person has started, in the order of Moje úkoly, and leads to all of theirs', async () => {
    let main = await mainFor(JANA)
    let today = pragueDay(now())
    let due = today.subtract({ days: 2 })
    let late = [weekdayDeadlineText(due, today), shortDeadlineText(due, today)]
      .map((text) => `${text} · po termínu`.replaceAll(NBSP, ' '))
      .join('|')

    assert.deepEqual(rowsUnder(main, 'started-title'), [
      `|Po termínu|${late}| · Web · #1| → /boards/web/tasks/1`,
      '|Začatý bez termínu|bez termínu|bez termínu| · Spolek · #1| → /boards/spolek/tasks/1',
    ])
    assert.equal([...main.matchAll(/data-record-row-late=""/g)].length, 1)
    assert.match(main, /Rozpracované <span[^>]*>2<\/span>/)
    assert.match(main, /href="\/my"[^>]*><span>Všechny moje úkoly \(3\)</)
  })

  it('says of each open board what waits there, and of a closed one that it is to read only', async () => {
    let rows = rowsUnder(await mainFor(JANA), 'boards-title')
    let [spolek, web, archiv] = rows

    assert.equal(rows.length, 3)
    assert.equal(
      spolek,
      '|Spolek|3 k řešení, z toho |1 volný| · 1 rozpracovaný · 1 v zásobníku| → /boards/spolek',
    )
    assert.equal(web, '|Web|0 k řešení · 1 rozpracovaný · 0 v zásobníku| → /boards/web')
    assert.match(
      archiv!,
      /^\|Archiv\|zavřená \d+\. \d+\. \d{4} · jen ke čtení\| → \/boards\/archiv$/,
    )
  })

  it('leaves the group out with nothing started, and the link too without a task', async () => {
    let tomas = await mainFor(TOMAS)
    assert.doesNotMatch(tomas, /Rozpracované|Všechny moje úkoly/)
    assert.match(tomas, /href="\/my"[^>]*><span>Moje úkoly</)

    let eva = await mainFor(EVA)
    assert.doesNotMatch(eva, /Rozpracované|href="\/my"/)
  })
})
