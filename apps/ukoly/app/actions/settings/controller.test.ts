import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readDialogReturn } from '@vednemesicnik/server-kit/fixtures/dialog-return.ts'
import { readSectionHeadings } from '@vednemesicnik/server-kit/fixtures/section-headings.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { seedTasks, SPOLEK_TASKS } from '../../seed-tasks.server.ts'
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
let marie: TestBrowser

const SETTINGS = routes.settings.index.href()
const SPOLEK = { group: 'vsichni', key: 'spolek', name: 'Spolek' }

async function settingsPage(browser = marie): Promise<string> {
  return textOf(browser.get(SETTINGS))
}

async function send(path: string, fields: Record<string, string> = {}): Promise<Response> {
  return marie.post(path, { _csrf: await marie.csrfToken(SETTINGS), ...fields })
}

/** The refused dialog's errors, in the order of its fields. */
async function errorsOf(response: Response): Promise<string[]> {
  assert.equal(response.status, 400)
  let page = await textOf(response)
  return [...page.matchAll(/data-field-error=""[\s\S]*?<\/svg><span>([^<]+)</g)].map(
    ([, error = '']) => error,
  )
}

describe('Settings of Úkoly', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('settings')
    marie = testApp.browser()
    await marie.signIn(MARIE)
  })

  after(async () => {
    await testApp.close()
  })

  it('has the sections of who gets in, each named by its heading', async () => {
    assert.deepEqual(readSectionHeadings(await settingsPage()), ['Nástěnky', 'Správci'])
  })

  it('answers 404 to somebody who does not administer', async () => {
    let jana = testApp.browser()
    await jana.signIn(JANA)

    assert.equal((await jana.get(SETTINGS)).status, 404)
    assert.equal((await jana.get(routes.settings.boards.add.href())).status, 404)
  })

  it('adds a board, says so and lists it with its address and who added it', async () => {
    let saved = await addBoard(marie, SPOLEK)
    assert.equal(saved.status, 303)

    let page = await settingsPage()
    assert.match(page, /Přidána nástěnka Spolek\./)
    assert.match(page, /\/boards\/spolek · bez úkolů · Přidáno [\d. ]+ · od účtu Marie Horáková</)
    assert.doesNotMatch(page, /nejste ve skupině/)
  })

  it('says on the row that the administrator is not in the group', async () => {
    await addBoard(marie, { group: 'sefredaktorstvo', key: 'sefredakce', name: 'Šéfredakce' })

    assert.match(await settingsPage(), /nejste ve skupině, úkoly můžete číst a mazat/)
  })

  it('refuses each field with its own sentence, and keeps what was sent', async () => {
    let empty = await addBoard(marie, { group: '', key: '', name: ' ' })
    assert.deepEqual((await errorsOf(empty)).slice(0, 2), [
      'Zadejte název nástěnky.',
      'Zadejte klíč do adresy.',
    ])

    let long = await addBoard(marie, {
      group: 'vsichni',
      key: 'a'.repeat(41),
      name: 'a'.repeat(41),
    })
    assert.deepEqual(await errorsOf(long), [
      'Zkraťte název na nejvýš 40 znaků.',
      'Zkraťte klíč na nejvýš 40 znaků.',
    ])

    let accented = await addBoard(marie, { group: 'vybor', key: 'výbor', name: 'Výbor' })
    let page = await textOf(accented)
    assert.match(page, /Použijte jen malá písmena bez diakritiky, číslice a pomlčku\./)
    assert.match(page, /value="výbor"/)
  })

  it('refuses a group that is off the domain, or that the membership script does not know', async () => {
    let foreign = await addBoard(marie, { ...SPOLEK, group: 'skupina@external.test' })
    assert.equal((await errorsOf(foreign)).length, 1)

    let unknown = await addBoard(marie, { ...SPOLEK, group: 'nikdo' })
    assert.match((await errorsOf(unknown)).join(), /nikdo@vednemesicnik\.test/)
    assert.doesNotMatch(await settingsPage(), /\/boards\/spolek/)
  })

  it('names the board that holds a value already', async () => {
    await addBoard(marie, SPOLEK)

    assert.deepEqual(await errorsOf(await addBoard(marie, SPOLEK)), [
      'Zvolte jiný název. Nástěnka Spolek už existuje.',
      'Zvolte jiný klíč. Tento už má nástěnka Spolek.',
      'Zadejte jinou skupinu. Tato skupina už má nástěnku Spolek.',
    ])
  })

  it('edits the name and the group, never the key', async () => {
    await addBoard(marie, SPOLEK)
    let edit = routes.settings.boards.edit.href({ key: 'spolek' })
    let dialog = await textOf(marie.get(edit))
    assert.match(dialog, /Upravit nástěnku Spolek/)
    assert.match(dialog, /Nejde změnit: je v odkazech na úkoly\./)

    let saved = await send(edit, {
      group: 'vybor@vednemesicnik.test',
      key: 'jiny',
      name: 'Celý spolek',
    })
    assert.equal(saved.status, 303)
    let page = await settingsPage()
    assert.match(page, /Nástěnka Celý spolek je uložená\./)
    assert.match(page, /\/boards\/spolek · /)
    assert.match(page, /vybor@vednemesicnik\.test/)
    assert.doesNotMatch(page, /\/boards\/jiny/)
  })

  it('closes a board for good after a question', async () => {
    await addBoard(marie, SPOLEK)
    let close = routes.settings.boards.askClose.href({ key: 'spolek' })
    let settings = await settingsPage()
    assert.match(settings, />Zavřít<span class="vdm-sr-only"> nástěnku Spolek<\/span>/)
    assert.match(settings, /<ul data-stacks-actions=""/)
    let question = await textOf(marie.get(close))
    assert.match(question, /Zavřít nástěnku\?/)
    assert.match(question, /<strong>Spolek<\/strong>/)

    assert.equal((await send(close)).status, 303)
    let page = await settingsPage()
    assert.match(page, /Nástěnka Spolek je zavřená\./)
    assert.match(page, /Zavřeno [\d. ]+ · smaže se [\d. ]+</)
    assert.match(page, />Zavřená</)
    assert.doesNotMatch(page, /\/boards\/spolek\/(?:edit|close)/)

    for (let path of [close, routes.settings.boards.edit.href({ key: 'spolek' })]) {
      let response = await marie.get(path)
      assert.equal(response.headers.get('Location'), SETTINGS, path)
    }
  })

  it('tells of a group the membership script stopped knowing, not of a script that is down', async () => {
    await addBoard(marie, SPOLEK)
    let note = /Požádejte správce domény o povolení ověřování členství ve skupině vsichni@/

    /* Another administrator, for whom no answer is kept yet. */
    await send(routes.settings.admins.add.href(), { email: TOMAS.email })
    testApp.membership.setMode('unknown-group')
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    assert.match(await settingsPage(tomas), note)

    await send(routes.settings.admins.add.href(), { email: JANA.email })
    testApp.membership.setMode('unavailable')
    let jana = testApp.browser()
    await jana.signIn(JANA)
    let page = await settingsPage(jana)
    assert.doesNotMatch(page, note)
    assert.doesNotMatch(page, /nejste ve skupině/)
  })

  it('has what opened a dialog, and a heading, for the focus once the dialog is closed', async () => {
    assert.deepEqual(readDialogReturn(await settingsPage(), routes.settings.boards.add.href()), {
      hasHeading: true,
      isDrawn: true,
      openers: ['link'],
    })
  })

  it('answers an unknown board or administrator in an address as Settings itself', async () => {
    for (let href of [
      routes.settings.boards.edit.href({ key: 'nic' }),
      routes.settings.boards.askClose.href({ key: 'nic' }),
      routes.settings.admins.askRemove.href({ id: newRowId() }),
      routes.settings.admins.askRemove.href({ id: '1' }),
    ]) {
      let response = await marie.get(href)
      assert.equal(response.status, 303, href)
      assert.equal(response.headers.get('Location'), SETTINGS, href)
    }
  })

  it('adds an administrator, and takes the role away at once after a question', async () => {
    let added = await send(routes.settings.admins.add.href(), { email: TOMAS.email })
    assert.equal(added.status, 303)
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    assert.equal((await tomas.get(SETTINGS)).status, 200)

    let page = await settingsPage()
    assert.match(page, /tomas\.dvorak@vednemesicnik\.test je správcem\./)
    let removals = [...page.matchAll(/href="(\/settings\/admins\/[^"]+\/remove)"/g)]
    assert.equal(removals.length, 1)
    let [[, remove = ''] = []] = removals
    assert.match(
      await textOf(marie.get(remove)),
      /Přihlásit se může dál a uvidí jen nástěnky svých skupin\./,
    )

    assert.equal((await send(remove)).status, 303)
    assert.equal((await tomas.get(SETTINGS)).status, 404)
  })

  it('refuses an administrator off the domain, and one already there', async () => {
    for (let email of ['nekdo@external.test', MARIE.email]) {
      let refused = await send(routes.settings.admins.add.href(), { email })
      assert.equal(refused.status, 400, email)
    }
  })

  it('keeps the last administrator, whoever sends the form', async () => {
    let page = await settingsPage()
    assert.doesNotMatch(page, /\/settings\/admins\/[^"]+\/remove/)

    let database = new DatabaseSync(testApp.databaseFile, { readOnly: true })
    let row = database.prepare('SELECT id FROM administrators').get() as { id: string }
    database.close()
    await send(routes.settings.admins.remove.href({ id: row.id }))
    assert.equal((await marie.get(SETTINGS)).status, 200)
  })

  it('sends a form of somebody who lost the role home with a toast', async () => {
    await send(routes.settings.admins.add.href(), { email: TOMAS.email })
    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    let token = await tomas.csrfToken(routes.settings.boards.add.href())
    let [, remove = ''] =
      /href="(\/settings\/admins\/[^"]+\/remove)"/.exec(await settingsPage()) ?? []
    await send(remove)

    let response = await tomas.post(routes.settings.boards.create.href(), {
      _csrf: token,
      ...SPOLEK,
    })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.home.href())
    assert.match(
      await textOf(tomas.get(routes.home.href())),
      /Už nemáte oprávnění správce\. Změna se neuložila\./,
    )
  })

  it('counts the tasks of each board, a closed one too', async () => {
    await addBoard(marie, SPOLEK)
    await addBoard(marie, { group: 'redakce', key: 'redakce', name: 'Redakce' })
    await seedTasks(testApp.database, 'spolek', SPOLEK_TASKS.slice(0, 2))
    await seedTasks(testApp.database, 'redakce', SPOLEK_TASKS.slice(0, 1))
    await send(routes.settings.boards.close.href({ key: 'redakce' }))

    let page = await settingsPage()
    assert.match(page, /\/boards\/spolek · 2 úkoly</)
    assert.match(page, /\/boards\/redakce · 1 úkol · Zavřeno/)
  })
})
