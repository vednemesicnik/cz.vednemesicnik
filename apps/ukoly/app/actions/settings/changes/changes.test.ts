import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readSectionHeadings } from '@vednemesicnik/server-kit/fixtures/section-headings.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { createPeopleStore } from '../../../data/people.server.ts'
import { deleteExpiredTasks } from '../../../data/retention.server.ts'
import { now } from '../../../domain/time.ts'
import { routes } from '../../../routes.ts'
import {
  addBoard,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../../../test-app.server.ts'

/* _Změny Nastavení_ (`20e`) and its section in Settings (`20a`), through the whole app. */

const SETTINGS = routes.settings.index.href()
const CHANGES = routes.settings.changes.href()
const REDAKCE = { group: 'redakce', key: 'redakce', name: 'Redakce' }

let testApp: TestApp
let marie: TestBrowser

async function send(path: string, fields: Record<string, string> = {}): Promise<void> {
  let sent = await marie.post(path, { _csrf: await marie.csrfToken(SETTINGS), ...fields })
  assert.equal(sent.status, 303, path)
}

/** The page of changes as text, with ordinary spaces. */
async function changesText(): Promise<string> {
  let page = await textOf(marie.get(CHANGES))
  return page
    .slice(page.indexOf('<main'))
    .replace(/<style.*?<\/style>|<[^>]*>/gs, '')
    .replaceAll(NBSP, ' ')
    .replaceAll('\u2060', '')
}

describe('the changes of Settings of Úkoly', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('changes')
    marie = testApp.browser()
    await marie.signIn(MARIE)
  })

  after(async () => {
    await testApp.close()
  })

  it('are behind the section that ends Settings, once there are any', async () => {
    assert.deepEqual(readSectionHeadings(await textOf(marie.get(SETTINGS))), [
      'Nástěnky',
      'Správci',
    ])
    assert.match(await changesText(), /Zatím tu nejsou žádné záznamy\./)

    await addBoard(marie, REDAKCE)

    let settings = await textOf(marie.get(SETTINGS))
    assert.deepEqual(readSectionHeadings(settings), ['Nástěnky', 'Správci', 'Změny Nastavení'])
    assert.ok(settings.includes(`href="${CHANGES}"`))
    assert.ok(
      (await changesText()).includes(
        'Nastavena skupina nástěnky Redakce: redakce@vednemesicnik.test',
      ),
    )
    assert.match(settings, /Poslední změna [\d. ]+, \d+:\d\d · Marie Horáková/)
  })

  it('say what was done with a board, who did it and when', async () => {
    await addBoard(marie, REDAKCE)
    await send(routes.settings.boards.edit.href({ key: 'redakce' }), {
      group: 'vybor@vednemesicnik.test',
      name: 'Redakce a web',
    })
    await send(routes.settings.boards.close.href({ key: 'redakce' }))

    let page = await changesText()
    let sentences = [
      'Zavřena nástěnka Redakce a web',
      'Změněn název nástěnky: Redakce → Redakce a web',
      'Změněna skupina nástěnky Redakce a web: redakce@vednemesicnik.test → vybor@vednemesicnik.test',
      'Přidána nástěnka Redakce',
      'Nastavena skupina nástěnky Redakce: redakce@vednemesicnik.test',
    ]
    let rows = sentences.map((sentence) => `${sentence} · Marie Horáková`)
    let places = rows.map((row) => page.indexOf(row))
    assert.ok(!places.includes(-1), page)
    assert.deepEqual(
      places.toSorted((one, other) => one - other),
      places,
    )
    assert.match(page, /\d{4}, \d+:\d\dZavřena nástěnka/)
    assert.doesNotMatch(page, /Správci/)
  })

  it('say who became an administrator and who no longer is', async () => {
    await send(routes.settings.admins.add.href(), { email: TOMAS.email })
    let [, remove = ''] =
      /href="(\/settings\/admins\/[^"]+\/remove)"/.exec(await textOf(marie.get(SETTINGS))) ?? []
    await send(remove)

    let page = await changesText()
    assert.ok(page.includes(`Přidán správce ${TOMAS.email} · Marie Horáková`), page)
    assert.ok(page.includes(`Odebrán správce ${TOMAS.email} · Marie Horáková`), page)
  })

  it('tell two people of one name apart by their addresses', async () => {
    await addBoard(marie, REDAKCE)
    let people = createPeopleStore(testApp.database)
    await people.recordSignIn('horakova.marie@vednemesicnik.test', MARIE.name, now())

    let who = `Marie Horáková, ${MARIE.email}`
    assert.ok((await changesText()).includes(`Přidána nástěnka Redakce · ${who}`))
  })

  it('name the group’s board as it was called then, also once the board is deleted', async () => {
    await addBoard(marie, REDAKCE)
    await send(routes.settings.boards.edit.href({ key: 'redakce' }), {
      group: 'vybor@vednemesicnik.test',
      name: 'Stará redakce',
    })
    await send(routes.settings.boards.close.href({ key: 'redakce' }))
    await deleteExpiredTasks(testApp.database, now().add({ hours: 24 * 366 * 3 }))
    assert.doesNotMatch(await textOf(marie.get(SETTINGS)), /\/boards\/redakce/)

    let page = await changesText()
    assert.match(page, /Změněna skupina nástěnky Stará redakce: redakce@/)
    assert.match(page, /Nastavena skupina nástěnky Redakce: redakce@/)
  })

  it('are not there for somebody who does not administer', async () => {
    let jana = testApp.browser()
    await jana.signIn(JANA)
    assert.equal((await jana.get(CHANGES)).status, 404)
  })
})
