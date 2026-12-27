import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { DatabaseSync } from 'node:sqlite'
import { after, before, describe, it } from 'remix/test'

import { routes } from '../routes.ts'
import { type SeededTask, seedTasks } from '../seed-tasks.server.ts'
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
let ids: Record<'jana' | 'marie' | 'tomas', string>

const SPOLEK = routes.board.href({ key: 'spolek' })

function toDo(title: string, solvers: SeededTask['solvers'] = []): SeededTask {
  return { addedBy: 'marie', addedDaysAgo: 9, isReady: true, readyDaysAgo: 8, solvers, title }
}

const TASKS: readonly SeededTask[] = [
  toDo('Janin', [{ daysAgo: 3, who: 'jana' }]),
  toDo('Společný', [
    { daysAgo: 3, who: 'tomas' },
    { daysAgo: 2, who: 'jana' },
  ]),
  toDo('Volný úkol'),
  { addedBy: 'marie', addedDaysAgo: 9, title: 'Nápad' },
]

function idsOfPeople(): typeof ids {
  let connection = new DatabaseSync(testApp.databaseFile)
  try {
    let find = connection.prepare('SELECT id FROM people WHERE email = ?')
    let idOf = ({ email }: { email: string }) => (find.get(email) as { id: string }).id
    return { jana: idOf(JANA), marie: idOf(MARIE), tomas: idOf(TOMAS) }
  } finally {
    connection.close()
  }
}

async function shownOn(browser: TestBrowser, address: string) {
  let page = (await textOf(browser.get(address))).replaceAll(NBSP, ' ')
  let main = /<main[\s\S]*<\/main>/.exec(page)?.[0] ?? ''
  let nav = /<nav aria-label="Zobrazit úkoly"[\s\S]*?<\/nav>/.exec(main)?.[0] ?? ''
  let plain = (html: string | undefined) =>
    (html ?? '').replaceAll(/<style[\s\S]*?<\/style>|<[^>]+>/g, '')
  return {
    chosen: plain(/<(a|summary) [^>]*aria-current="true"[^>]*>([\s\S]*?)<\/\1>/.exec(nav)?.[2]),
    empty: plain(main.slice(main.indexOf('</nav>'))),
    nav,
    offered: [...nav.matchAll(/<label[^>]*>([\s\S]*?)<\/label>/g)].map(([, label]) => plain(label)),
    page,
    ticked: [...nav.matchAll(/<input[^>]*>/g)]
      .map(([input]) => input)
      .filter((input) => /\schecked/.test(input))
      .map((input) => /value="([^"]*)"/.exec(input)?.[1]),
    titles: ['Janin', 'Společný', 'Volný úkol', 'Nápad'].filter((title) =>
      main.includes(`>${title}<`),
    ),
  }
}

describe('the filter of a board by solver (11c)', () => {
  before(async () => {
    testApp = await startTestApp('board-filter')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    await testApp.browser().signIn(TOMAS)
    jana = testApp.browser()
    await jana.signIn(JANA)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
    await addBoard(marie, { group: 'vybor', key: 'vybor', name: 'Výbor' })
    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
    await addBoard(marie, { group: 'redakce', key: 'redakce', name: 'Redakce' })
    await seedTasks(testApp.database, 'spolek', TASKS)
    await seedTasks(testApp.database, 'redakce', [toDo('Janin', [{ daysAgo: 3, who: 'jana' }])])
    await marie.post(routes.settings.boards.close.href({ key: 'redakce' }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
    ids = idsOfPeople()
  })

  after(() => testApp.close())

  it('shows everything at first, and offers the viewer and whoever has a task', async () => {
    let shown = await shownOn(jana, SPOLEK)
    assert.equal(shown.chosen, 'Všechny')
    assert.deepEqual(shown.titles, ['Janin', 'Společný', 'Volný úkol', 'Nápad'])
    assert.deepEqual(shown.offered, ['Jana Nováková (vy)2 úkoly', 'Tomáš Dvořák1 úkol'])
    assert.match(shown.nav, /href="\/boards\/spolek\?solver=me"/)
    assert.match(shown.nav, /href="\/boards\/spolek\?solver=none"/)
  })

  it('shows the person’s own tasks, however the address names them', async () => {
    for (let value of ['me', ids.jana]) {
      let shown = await shownOn(jana, `${SPOLEK}?solver=${value}`)
      assert.equal(shown.chosen, 'Moje2')
      assert.deepEqual(shown.titles, ['Janin', 'Společný'])
      assert.deepEqual(shown.ticked, ['me'])
    }
  })

  it('shows the tasks nobody has', async () => {
    let shown = await shownOn(jana, `${SPOLEK}?solver=none`)
    assert.equal(shown.chosen, 'Bez řešitele2')
    assert.deepEqual(shown.titles, ['Volný úkol', 'Nápad'])
  })

  it('shows the tasks of anybody chosen, each once, and says whose they are', async () => {
    let one = await shownOn(jana, `${SPOLEK}?solver=${ids.tomas}`)
    assert.equal(one.chosen, 'Řešitelé: Tomáš Dvořák. Počet úkolů: 1')
    assert.deepEqual(one.titles, ['Společný'])

    let two = await shownOn(jana, `${SPOLEK}?solver=${ids.tomas}&solver=me`)
    assert.equal(two.chosen, 'Řešitelé: Vy a Tomáš Dvořák. Počet úkolů: 2')
    assert.deepEqual(two.titles, ['Janin', 'Společný'])
    assert.deepEqual(two.ticked, ['me', ids.tomas])
  })

  it('says in an empty column why it is empty', async () => {
    let shown = await shownOn(jana, `${SPOLEK}?solver=me`)
    assert.match(shown.empty, /Úkoly v zásobníku nemají řešitele\./)
    assert.match(shown.empty, /Žádný váš úkol\./)
  })

  it('keeps a chosen person the board names, though they have no task on it', async () => {
    let shown = await shownOn(jana, `${SPOLEK}?solver=${ids.marie}`)
    assert.equal(shown.chosen, 'Řešitelé: Marie Horáková. Počet úkolů: 0')
    assert.deepEqual(shown.titles, [])
  })

  it('skips an ID nobody has', async () => {
    assert.equal((await shownOn(jana, `${SPOLEK}?solver=nobody`)).chosen, 'Všechny')
  })

  it('does not name a person this board never named, whoever has their ID', async () => {
    let shown = await shownOn(jana, `${routes.board.href({ key: 'redakce' })}?solver=${ids.tomas}`)
    assert.equal(shown.chosen, 'Všechny')
    assert.doesNotMatch(shown.page, /Tomáš Dvořák/)
  })

  it('stands on a closed board, and for an administrator outside the group', async () => {
    let redakce = `${routes.board.href({ key: 'redakce' })}?solver=me`
    assert.equal((await shownOn(jana, redakce)).chosen, 'Moje1')
    assert.equal((await shownOn(marie, redakce)).chosen, 'Moje0')
  })

  it('leaves an empty board without a filter', async () => {
    assert.equal((await shownOn(marie, `${routes.board.href({ key: 'vybor' })}?solver=me`)).nav, '')
  })

  it('answers a board that is not theirs as a key nobody has', async () => {
    let foreign = await jana.get(`${routes.board.href({ key: 'sefredakce' })}?solver=me`)
    let unknown = await jana.get(`${routes.board.href({ key: 'neznama' })}?solver=me`)
    assert.equal(foreign.status, 404)
    assert.equal(unknown.status, 404)
  })
})
