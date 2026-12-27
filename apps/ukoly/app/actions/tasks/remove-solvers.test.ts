import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, before, beforeEach, describe, it } from 'remix/test'

import { createPeopleStore } from '../../data/people.server.ts'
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

const GROUP = 'vsichni@vednemesicnik.test'
const ELISKA = 'eliska.prochazkova@vednemesicnik.test'

let testApp: TestApp
let jana: TestBrowser
let marie: TestBrowser
let ids: { eliska: string; jana: string; tomas: string }
/** The number of the task of the test: Eliška, Tomáš and Jana have it, and it is started. */
let number: number

/** Eliška is in no group; Jana, Marie and Tomáš are in this one until a test takes them out. */
const TASK: SeededTask = {
  addedBy: 'marie',
  addedDaysAgo: 9,
  isReady: true,
  steps: [
    { by: 'eliska', daysAgo: 5, move: 'take' },
    { by: 'tomas', daysAgo: 4, move: 'take' },
    { by: 'jana', daysAgo: 3, move: 'take' },
    { by: 'jana', daysAgo: 2, move: 'start' },
  ],
  title: 'Podklady',
}

function hrefOf(name: 'askRemoveSolvers' | 'letGo' | 'removeSolvers' | 'show', key = 'spolek') {
  return routes.tasks[name].href({ key, number: String(number) })
}

function plain(page: string): string {
  return page.replaceAll(NBSP, ' ')
}

async function pageOf(browser: TestBrowser, href: string): Promise<string> {
  return plain(await textOf(browser.get(href)))
}

/** The names beside the boxes of the dialog, a checked one with a tick. */
function choicesOf(page: string): string[] {
  return [...page.matchAll(/<input([^>]*type="checkbox"[^>]*)>([\s\S]*?)<\/label>/g)].map(
    ([, input, words]) =>
      `${/\bchecked\b/.test(input!) ? '✓ ' : ''}${words!.replaceAll(/<[^>]+>/g, '').trim()}`,
  )
}

function removal(solverIds: readonly string[], fields: Record<string, string> = {}) {
  return async (browser: TestBrowser): Promise<Response> => {
    let body = new URLSearchParams({
      _csrf: await browser.csrfToken(routes.home.href()),
      version: '5',
      ...fields,
    })
    for (let id of solverIds) body.append('solver', id)
    return browser.post(hrefOf('removeSolvers'), body)
  }
}

async function solversOf(): Promise<string> {
  let page = await pageOf(jana, hrefOf('show'))
  let list = /Řešitelé<\/h[\s\S]*?<ul[\s\S]*?<\/ul>/.exec(page)?.[0] ?? ''
  return ['Eliška', 'Tomáš', 'Vy'].filter((name) => list.includes(name)).join(', ')
}

describe('taking solvers off a task (14c)', () => {
  before(async () => {
    testApp = await startTestApp('remove-solvers')
    ;[jana, marie] = [testApp.browser(), testApp.browser()] as const
    await marie.signIn(MARIE)
    await jana.signIn(JANA)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
  })

  after(() => testApp.close())

  beforeEach(async () => {
    testApp.membership.setMode('answers')
    testApp.membership.setMembers(GROUP, [MARIE.email, JANA.email, TOMAS.email])
    ;[number] = (await seedTasks(testApp.database, 'spolek', [TASK])) as [number]
    let people = createPeopleStore(testApp.database)
    ids = {
      eliska: (await people.find(ELISKA))!.id,
      jana: (await people.find(JANA.email))!.id,
      tomas: (await people.find(TOMAS.email))!.id,
    }
  })

  it('is offered under the solvers where somebody else has an open task', async () => {
    assert.match(await pageOf(jana, hrefOf('show')), /Řešitel už ve skupině není\?/)
    for (let [steps, isOffered] of [
      [[{ by: 'jana', daysAgo: 3, move: 'take' }], false],
      [[], false],
      [TASK.steps!, true],
      [[...TASK.steps!, { by: 'jana', daysAgo: 1, move: { move: 'finish', result: null } }], false],
    ] as const) {
      ;[number] = (await seedTasks(testApp.database, 'spolek', [
        { ...TASK, steps: [...steps] },
      ])) as [number]
      let page = await pageOf(jana, hrefOf('show'))
      assert.equal(page.includes('Řešitel už ve skupině není?'), isOffered)
      let asked = await jana.get(hrefOf('askRemoveSolvers'))
      assert.equal(asked.status, isOffered ? 200 : 302)
    }
  })

  it('asks whom, everybody but the person themself, and names nobody by address', async () => {
    let page = await pageOf(jana, hrefOf('askRemoveSolvers'))
    assert.match(page, /Odebrat řešitele úkolu „Podklady“/)
    assert.match(page, /kdo už není ve skupině vsichni@vednemesicnik\.test\./)
    assert.deepEqual(choicesOf(page), ['Eliška Procházková', 'Tomáš Dvořák'])
    assert.match(page, /<a (?=[^>]*autofocus)(?=[^>]*data-dialog-cancel)[^>]*>Zpět</)
    assert.doesNotMatch(page, /eliska\.prochazkova@|tomas\.dvorak@/)
  })

  it('has the only other solver chosen already', async () => {
    ;[number] = (await seedTasks(testApp.database, 'spolek', [
      { ...TASK, steps: TASK.steps!.slice(0, 1) },
    ])) as [number]
    assert.deepEqual(choicesOf(await pageOf(jana, hrefOf('askRemoveSolvers'))), [
      '✓ Eliška Procházková',
    ])
  })

  it('takes off several who have left, with one event that names them', async () => {
    testApp.membership.setMembers(GROUP, [MARIE.email, JANA.email])
    let answer = await removal([ids.tomas, ids.eliska])(jana)
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('location'), hrefOf('show'))
    let page = await pageOf(jana, hrefOf('show'))
    assert.ok(page.includes(`Úkol #${number} už neřeší: Eliška Procházková, Tomáš Dvořák.`))
    assert.match(page, /Odebrání řešitelů/)
    assert.match(page, /Řešitelé mimo skupinu: /)
    assert.match(page, /Rozpracováno/)
    assert.equal(await solversOf(), 'Vy')
  })

  it('puts a started task back when the last solver goes, and says so when sent twice', async () => {
    await jana.post(hrefOf('letGo'), { _csrf: await jana.csrfToken(routes.home.href()) })
    testApp.membership.setMembers(GROUP, [MARIE.email, JANA.email])
    await removal([ids.eliska, ids.tomas], { version: '6' })(jana)
    await removal([ids.eliska, ids.tomas], { version: '6' })(jana)
    let page = await pageOf(jana, hrefOf('show'))
    assert.ok(
      page.includes(
        `Úkol #${number} je zpět ve sloupci K řešení a už ho neřeší: Eliška Procházková, Tomáš Dvořák.`,
      ),
    )
  })

  it('takes off nobody while one of them is in the group, and keeps the choice', async () => {
    let answer = await removal([ids.eliska, ids.tomas])(jana)
    assert.equal(answer.status, 400)
    let page = plain(await answer.text())
    assert.match(
      page,
      /Odškrtněte jméno, které je podle ověření stále ve skupině: Tomáš Dvořák\. Nikdo nebyl odebrán\./,
    )
    assert.deepEqual(choicesOf(page), ['✓ Eliška Procházková', '✓ Tomáš Dvořák'])
    assert.match(page, /<fieldset (?=[^>]*autofocus)(?=[^>]*aria-describedby)/)
    assert.equal(await solversOf(), 'Eliška, Tomáš, Vy')
  })

  it('says that nobody can go when the whole list is in the group', async () => {
    testApp.membership.setMembers(GROUP, [MARIE.email, JANA.email, TOMAS.email, ELISKA])
    let page = plain(await (await removal([ids.eliska, ids.tomas])(jana)).text())
    assert.match(
      page,
      /Teď nejde odebrat nikoho\. Podle ověření stále ve skupině: Eliška Procházková, Tomáš Dvořák\./,
    )
  })

  it('asks for a choice before it asks the service', async () => {
    testApp.membership.setMode('unavailable')
    let answer = await removal([])(jana)
    assert.equal(answer.status, 400)
    let page = plain(await answer.text())
    assert.match(page, /Vyberte aspoň jednoho řešitele\./)
    assert.deepEqual(choicesOf(page), ['Eliška Procházková', 'Tomáš Dvořák'])
  })

  it('takes off nobody when the service does not answer, whatever it said before', async () => {
    /* His page keeps the answer that he has left. */
    testApp.membership.setMembers(GROUP, [MARIE.email, JANA.email])
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    assert.equal((await tomas.get(hrefOf('show'))).status, 404)
    testApp.membership.setMode('unavailable')
    let answer = await removal([ids.tomas])(jana)
    assert.equal(answer.status, 409)
    let page = plain(await answer.text())
    assert.match(page, /Zkuste to za chvíli znovu\. Členství teď nelze ověřit\./)
    assert.deepEqual(choicesOf(page), ['Eliška Procházková', '✓ Tomáš Dvořák'])
    assert.equal(await solversOf(), 'Eliška, Tomáš, Vy')
  })

  it('goes by what the service says now, not by the answer kept for the pages', async () => {
    let { id: marieId } = (await createPeopleStore(testApp.database).find(MARIE.email))!
    await marie.post(routes.tasks.take.href({ key: 'spolek', number: String(number) }), {
      _csrf: await marie.csrfToken(routes.home.href()),
    })
    testApp.membership.setMembers(GROUP, [JANA.email])
    assert.match(await pageOf(marie, hrefOf('show')), /Podklady/)
    assert.equal((await removal([marieId], { version: '6' })(jana)).status, 303)
    assert.match(await pageOf(jana, hrefOf('show')), /už neřeší: Marie Horáková\./)
  })

  it('refuses whoever is not among the others who have the task', async () => {
    testApp.membership.setMembers(GROUP, [MARIE.email, JANA.email])
    let { id: marieId } = (await createPeopleStore(testApp.database).find(MARIE.email))!
    for (let id of [marieId, ids.jana, ELISKA]) {
      assert.equal((await removal([ids.eliska, id])(jana)).status, 303)
      assert.match(await pageOf(jana, hrefOf('show')), /mezitím změnil/)
    }
    assert.equal(await solversOf(), 'Eliška, Tomáš, Vy')
  })

  it('is refused on a version other than the task’s, but not when sent twice', async () => {
    for (let version of ['4', '6']) {
      assert.equal((await removal([ids.eliska], { version })(jana)).status, 303)
      assert.match(await pageOf(jana, hrefOf('show')), /mezitím změnil/, version)
    }
    await removal([ids.eliska])(jana)
    await removal([ids.eliska])(jana)
    let page = await pageOf(jana, hrefOf('show'))
    assert.ok(page.includes(`Úkol #${number} už neřeší: Eliška Procházková.`))
    assert.doesNotMatch(page, /mezitím změnil/)
    assert.equal(page.split('Odebrání řešitele').length, 2)
  })

  it('is for the members of an open board alone', async () => {
    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
    ;[number] = (await seedTasks(testApp.database, 'sefredakce', [TASK])) as [number]
    assert.equal((await marie.get(hrefOf('askRemoveSolvers', 'sefredakce'))).status, 404)
    let sent = {
      _csrf: await marie.csrfToken(routes.home.href()),
      solver: ids.eliska,
      version: '5',
    }
    assert.equal((await marie.post(hrefOf('removeSolvers', 'sefredakce'), sent)).status, 404)
    assert.doesNotMatch(await pageOf(marie, hrefOf('show', 'sefredakce')), /ve skupině není\?/)

    await addBoard(marie, { group: 'redakce', key: 'archiv', name: 'Archiv' })
    ;[number] = (await seedTasks(testApp.database, 'archiv', [TASK])) as [number]
    await marie.post(routes.settings.boards.close.href({ key: 'archiv' }), {
      _csrf: await marie.csrfToken(routes.settings.index.href()),
    })
    assert.equal(
      (await jana.get(hrefOf('askRemoveSolvers', 'archiv'))).headers.get('location'),
      hrefOf('show', 'archiv'),
    )
    let _csrf = await jana.csrfToken(routes.home.href())
    let fields = { _csrf, solver: ids.eliska, version: '5' }
    assert.equal((await jana.post(hrefOf('removeSolvers', 'archiv'), fields)).status, 303)
    assert.match(await pageOf(jana, hrefOf('show', 'archiv')), /zavřená\. Změny se neuložily\./)
  })
})
