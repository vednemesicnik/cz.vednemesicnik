import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { seedTasks, SPOLEK_TASKS } from '../../seed-tasks.server.ts'
import {
  addBoard,
  EVA,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../../test-app.server.ts'

let testApp: TestApp
let marie: TestBrowser
let jana: TestBrowser

/* Of `SPOLEK_TASKS`: one waiting to be started, a finished one and a cancelled one. */
const READY = 1
const DONE = 3
const CANCELLED = 4

/** The version `READY` is at before a test changes it: added, moved to _K řešení_ and taken. */
const READY_VERSION = '3'

function editHref(number: number, key = 'spolek'): string {
  return routes.tasks.edit.href({ key, number: String(number) })
}

function taskHref(number: number, key = 'spolek'): string {
  return routes.tasks.show.href({ key, number: String(number) })
}

async function pageOf(answer: Promise<Response> | Response): Promise<string> {
  return (await textOf(answer)).replaceAll('\u00a0', ' ')
}

/** The value of each input with this name. */
function valuesOf(page: string, name: string): string[] {
  return [...page.matchAll(/<input[^>]*>/g)]
    .map(([tag]) => tag)
    .filter((tag) => tag.includes(`name="${name}"`))
    .map((tag) => /value="([^"]*)"/.exec(tag)?.[1] ?? '')
}

/** Sends the edit of a task on the version given, or the one its form has now. */
async function send(
  browser: TestBrowser,
  number: number,
  fields: Record<string, string>,
  version?: string,
): Promise<Response> {
  let drawn = version ?? valuesOf(await pageOf(browser.get(editHref(number))), 'version')[0] ?? ''
  return browser.post(editHref(number), {
    _csrf: await browser.csrfToken(routes.home.href()),
    version: drawn,
    ...fields,
  })
}

describe('an edit of a task', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('edit-task')
    marie = testApp.browser()
    await marie.signIn(MARIE)
    await addBoard(marie, { group: 'vsichni', key: 'spolek', name: 'Spolek' })
    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })
    await seedTasks(testApp.database, 'spolek', SPOLEK_TASKS)
    await seedTasks(testApp.database, 'sefredakce', SPOLEK_TASKS)
    jana = testApp.browser()
    await jana.signIn(JANA)
  })

  after(async () => {
    await testApp.close()
  })

  it('opens from the task with what it holds, and without where it goes', async () => {
    assert.match(
      await pageOf(jana.get(taskHref(READY))),
      new RegExp(`href="${editHref(READY)}"[^>]*>Upravit<`),
    )
    let page = await pageOf(jana.get(editHref(READY)))
    assert.match(page, /<h1[^>]*>Upravit úkol</)
    assert.match(
      page,
      new RegExp(`href="${taskHref(READY)}"[\\s\\S]{0,200}Napsat závěrečnou zprávu`),
    )
    assert.deepEqual(valuesOf(page, 'title'), ['Napsat závěrečnou zprávu pro grant'])
    assert.ok(valuesOf(page, 'link-url').length > 0)
    assert.match(page, /Uložit změny/)
    assert.doesNotMatch(page, /name="destination"|Přidat úkol/)
  })

  it('is saved, said on the task and kept in its history with the text it replaced', async () => {
    let saved = await send(jana, READY, { description: 'Kratší popis.', title: 'Závěrečná zpráva' })
    assert.equal(saved.status, 303)
    assert.equal(saved.headers.get('Location'), taskHref(READY))

    let page = await pageOf(jana.get(taskHref(READY)))
    assert.match(page, /Změny úkolu #1 se uložily\./)
    assert.match(page, /<h1[^>]*>Závěrečná zpráva</)
    assert.match(page, /Upraveno: název, popis, /)
    assert.match(page, /Předchozí znění/)
    assert.match(page, /Napsat závěrečnou zprávu pro grant/)
  })

  it('says nothing and writes nothing when nothing was changed', async () => {
    await send(jana, READY, { title: 'Závěrečná zpráva' })
    await jana.get(taskHref(READY))
    let again = await send(jana, READY, { title: 'Závěrečná zpráva' })
    assert.equal(again.headers.get('Location'), taskHref(READY))
    let page = await pageOf(jana.get(taskHref(READY)))
    assert.doesNotMatch(page, /se uložily/)
    assert.equal(page.match(/Upraveno: /g)?.length, 1)
  })

  it('may correct a finished task, but not a cancelled one', async () => {
    assert.equal((await send(jana, DONE, { title: 'Zaplatit hosting' })).status, 303)

    assert.doesNotMatch(await pageOf(jana.get(taskHref(CANCELLED))), />Upravit</)
    let opened = await jana.get(editHref(CANCELLED))
    assert.equal(opened.headers.get('Location'), taskHref(CANCELLED))
  })

  it('comes back with its errors and the version it was made on', async () => {
    let refused = await send(jana, READY, { title: '' })
    assert.equal(refused.status, 400)
    let page = await pageOf(refused)
    assert.match(page, /Úkol se neuložil — 1 chyba/)
    assert.deepEqual(valuesOf(page, 'version'), [READY_VERSION])
  })

  it('adds a card of a link without script and keeps the version', async () => {
    let page = await pageOf(send(jana, READY, { intent: 'add-link', title: 'Rozepsaný' }))
    assert.deepEqual(valuesOf(page, 'title'), ['Rozepsaný'])
    assert.deepEqual(valuesOf(page, 'link-url'), [''])
    assert.deepEqual(valuesOf(page, 'version'), [READY_VERSION])
  })

  it('is refused when somebody was first, and shows the task now with what was written', async () => {
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    await send(tomas, READY, { title: 'Zpráva pro grant' }, READY_VERSION)

    let refused = await send(
      jana,
      READY,
      { description: 'Moje věta.', title: 'Můj <název>' },
      READY_VERSION,
    )
    assert.equal(refused.status, 409)
    let page = await pageOf(refused)
    assert.match(page, /Úkol se mezitím změnil/)
    assert.match(page, /\d+:\d\d · Upraveno: název, [^<]* · Tomáš Dvořák/)
    assert.match(page, /Vaše změny se neuložily\. Ve formuláři je aktuální znění\./)
    assert.match(page, /<b>Můj &lt;název&gt;\n<\/b>Moje věta\./)
    assert.deepEqual(valuesOf(page, 'title'), ['Zpráva pro grant'])
    assert.deepEqual(valuesOf(page, 'version'), ['4'])
    /* Another key than the form on the screen had, so nothing typed there is left in this one. */
    let keyOf = (drawn: string) => /<div data-rmx-key="([^"]+-\d+)"/.exec(drawn)?.[1]
    let key = keyOf(page)
    assert.match(key ?? '', /-4$/)
    /* Nor in the form of another task at the same version. */
    let other = keyOf(await pageOf(jana.get(editHref(DONE))))
    assert.match(other ?? '', /-4$/)
    assert.notEqual(other, key)

    assert.equal((await send(jana, READY, { title: 'Můj název' }, '4')).status, 303)
  })

  it('is refused on a task cancelled meanwhile, on its page and with what was written', async () => {
    let refused = await send(jana, CANCELLED, { title: 'Můj název' }, READY_VERSION)
    assert.equal(refused.status, 409)
    let page = await pageOf(refused)
    assert.match(page, /Úkol se mezitím změnil/)
    assert.match(page, / · Zrušeno · Marie Horáková/)
    assert.match(page, /Změna se neuložila\. Na stránce vidíte aktuální stav\./)
    assert.match(page, /<b>Můj název\n<\/b>/)
    assert.doesNotMatch(page, /<form[^>]*\/edit"/)
  })

  it('is refused on a board closed meanwhile, and what was written comes back', async () => {
    let token = await jana.csrfToken(editHref(READY))
    let close = routes.settings.boards.close.href({ key: 'spolek' })
    await marie.post(close, { _csrf: await marie.csrfToken(routes.settings.index.href()) })

    let refused = await jana.post(editHref(READY), {
      _csrf: token,
      title: 'Můj název',
      version: '1',
    })
    assert.equal(refused.status, 409)
    let page = await pageOf(refused)
    assert.match(page, /Nástěnka je od dnešních \d+:\d\d zavřená\. Změny se neuložily\./)
    assert.deepEqual(valuesOf(page, 'title'), ['Můj název'])

    let opened = await jana.get(editHref(READY))
    assert.equal(opened.headers.get('Location'), taskHref(READY))
    assert.doesNotMatch(await pageOf(jana.get(taskHref(READY))), />Upravit</)
  })

  it('comes back as text while the group cannot be checked, and can be sent again', async () => {
    testApp.membership.setMode('unavailable')
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    let refused = await send(tomas, READY, { title: 'Můj název' }, READY_VERSION)
    assert.equal(refused.status, 409)
    let page = await pageOf(refused)
    assert.match(page, /<b>Můj název\n<\/b>/)
    assert.doesNotMatch(page, /Spolek|Napsat závěrečnou/)

    testApp.membership.setMode('answers')
    let action = /<form[^>]*action="([^"]*\?retry=1)"/.exec(page)?.[1] ?? ''
    assert.equal(action, `${editHref(READY)}?retry=1`)
    let other = testApp.browser()
    await other.signIn(JANA)
    let again = await other.post(action, {
      _csrf: await other.csrfToken(routes.home.href()),
      title: valuesOf(page, 'title')[0] ?? '',
      version: valuesOf(page, 'version')[0] ?? '',
    })
    assert.equal(again.status, 303)
    assert.match(await pageOf(other.get(taskHref(READY))), /<h1[^>]*>Můj název</)
  })

  it('is not for somebody outside the group, an administrator included', async () => {
    let foreign = editHref(READY, 'sefredakce')
    assert.doesNotMatch(await pageOf(marie.get(taskHref(READY, 'sefredakce'))), />Upravit</)
    assert.equal((await marie.get(foreign)).status, 404)
    let sent = await marie.post(foreign, {
      _csrf: await marie.csrfToken(routes.home.href()),
      title: 'Úkol',
      version: '1',
    })
    assert.equal(sent.status, 404)

    let eva = testApp.browser()
    await eva.signIn(EVA)
    for (let href of [editHref(READY), editHref(99)]) {
      assert.equal((await eva.get(href)).status, 404)
    }
    assert.equal((await jana.get(editHref(99))).status, 404)
  })
})
