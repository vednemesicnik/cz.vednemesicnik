import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { settingsChanges } from '../../../data/schema.generated.ts'
import { textOf } from '../../../plain-text.ts'
import { routes } from '../../../routes.ts'
import {
  connectDriveAccount,
  createTestApp,
  seedAdmin,
  type TestApp,
  type TestBrowser,
} from '../../../test-app.server.ts'

/* _Změny Nastavení_ and its section in Settings, through the whole app. */

const SETTINGS = routes.settings.index.href()
const CHANGES = routes.settings.changes.href()
const MARIE = 'marie@vednemesicnik.test'
const NAMESAKE = 'horakova@vednemesicnik.test'
const JAKUB = 'jakub@vednemesicnik.test'
const BOARD = 'vybor@vednemesicnik.test'
const PROOFREADERS = 'korektori@vednemesicnik.test'

let app: TestApp
let marie: TestBrowser

/** The words of the page's own part. */
async function shownIn(browser: TestBrowser, path: string): Promise<string> {
  let page = await (await browser.get(path)).text()
  return textOf(page.slice(page.indexOf('<main')))
}

async function idOf(email: string): Promise<string> {
  let listed = [...(await app.directory.listAccounts()), ...(await app.directory.listGroups())]
  return listed.find((candidate) => candidate.email === email)?.id ?? ''
}

function addAccess(email: string, kind = 'account', browser = marie): Promise<Response> {
  return browser.post(routes.settings.addAccess.href(), { email, kind })
}

/** Checks that the page has these changes of Marie's, in this order. */
async function assertChanges(sentences: readonly string[]): Promise<void> {
  let page = await shownIn(marie, CHANGES)
  let places = sentences.map((sentence) => page.indexOf(`${sentence} · Marie Horáková`))
  assert.ok(!places.includes(-1), page)
  assert.deepEqual(
    places.toSorted((one, other) => one - other),
    places,
  )
  assert.equal(await app.database.count(settingsChanges), sentences.length)
}

describe('the changes of Settings', () => {
  beforeEach(async () => {
    app = await createTestApp()
    app.setMembership(BOARD, () => ({ groupName: 'Výbor', status: 'not-member' }))
    await seedAdmin(app, MARIE)
    marie = app.browser()
    await marie.signInAs(MARIE, 'Marie Horáková')
  })

  afterEach(() => app.close())

  it('are behind the section that ends Settings, once there are any', async () => {
    assert.doesNotMatch(await shownIn(marie, SETTINGS), /Změny Nastavení/)
    assert.match(await shownIn(marie, CHANGES), /Zatím tu nejsou žádné záznamy\./)

    await addAccess(JAKUB)

    let settings = await (await marie.get(SETTINGS)).text()
    assert.ok(settings.includes(`href="${CHANGES}"`))
    assert.match(
      await shownIn(marie, SETTINGS),
      /Poslední změna [\d. ]+, \d+:\d\d · Marie Horáková/,
    )
  })

  it('say who got access and lost it, and who administers', async () => {
    await addAccess(JAKUB)
    await addAccess(BOARD, 'group')
    let jakub = await idOf(JAKUB)
    await marie.post(routes.settings.setAdmin.href({ id: jakub }), { isAdmin: '1' })
    await marie.post(routes.settings.setAdmin.href({ id: jakub }), { isAdmin: '0' })
    await marie.post(routes.settings.removeAccount.href({ id: jakub }), {})
    await marie.post(routes.settings.removeGroup.href({ id: await idOf(BOARD) }), {})

    await assertChanges([
      `Odebrána skupina ${BOARD}`,
      `Odebrán účet ${JAKUB}`,
      `Odebráno oprávnění správce: ${JAKUB}`,
      `Nastaveno oprávnění správce: ${JAKUB}`,
      `Přidána skupina ${BOARD}`,
      `Přidán účet ${JAKUB}`,
    ])
  })

  it('say that an administrator’s account took the role along', async () => {
    await addAccess(JAKUB)
    let jakub = await idOf(JAKUB)
    await marie.post(routes.settings.setAdmin.href({ id: jakub }), { isAdmin: '1' })
    await marie.post(routes.settings.removeAccount.href({ id: jakub }), {})

    await assertChanges([
      `Odebrán účet ${JAKUB}`,
      `Odebráno oprávnění správce: ${JAKUB}`,
      `Nastaveno oprávnění správce: ${JAKUB}`,
      `Přidán účet ${JAKUB}`,
    ])
  })

  it('say the proofreaders’ address and the connected account', async () => {
    let save = (email: string) =>
      marie.post(routes.settings.saveProofreaders.href(), { email }, SETTINGS)
    await save(JAKUB)
    await save(PROOFREADERS)
    await save(PROOFREADERS)
    await connectDriveAccount(app)

    await assertChanges([
      `Změněna adresa korektorů: ${JAKUB} → ${PROOFREADERS}`,
      `Nastavena adresa korektorů: ${JAKUB}`,
      'Připojen účet publikace.app@vednemesicnik.test',
    ])
  })

  it('have no row for a change that was refused or changed nothing', async () => {
    await addAccess(JAKUB)
    let [own, jakub] = [await idOf(MARIE), await idOf(JAKUB)]
    let jakubs = app.browser()
    await jakubs.signInAs(JAKUB, 'Jakub Novák')

    await addAccess(JAKUB)
    await addAccess('jan@external.test')
    await addAccess('neznama@vednemesicnik.test', 'group')
    await marie.post(routes.settings.setAdmin.href({ id: own }), { isAdmin: '0' })
    await marie.post(routes.settings.setAdmin.href({ id: jakub }), { isAdmin: '0' })
    await marie.post(routes.settings.removeAccount.href({ id: own }), {})
    await marie.post(routes.settings.saveProofreaders.href(), { email: 'jan@external.test' })
    await addAccess('jan@vednemesicnik.test', 'account', jakubs)
    await jakubs.post(routes.settings.setAdmin.href({ id: own }), { isAdmin: '0' })
    await jakubs.post(routes.settings.removeAccount.href({ id: own }), {})
    await jakubs.post(routes.settings.saveProofreaders.href(), { email: PROOFREADERS })

    await assertChanges([`Přidán účet ${JAKUB}`])
  })

  it('tell two people of one name apart by their addresses', async () => {
    await addAccess(NAMESAKE)
    await marie.post(routes.settings.setAdmin.href({ id: await idOf(NAMESAKE) }), { isAdmin: '1' })
    let namesake = app.browser()
    await namesake.signInAs(NAMESAKE, 'Marie Horáková')
    await addAccess(JAKUB, 'account', namesake)

    let page = await shownIn(marie, CHANGES)
    assert.match(page, new RegExp(`Přidán účet ${JAKUB} · Marie Horáková[^·]*${NAMESAKE}`))
    assert.match(page, new RegExp(`Přidán účet ${NAMESAKE} · Marie Horáková[^·]*${MARIE}`))
  })

  it('are for an administrator alone', async () => {
    await addAccess(JAKUB)
    let jakub = app.browser()
    await jakub.signInAs(JAKUB, 'Jakub Novák')

    assert.equal((await jakub.get(CHANGES)).status, 403)
    assert.doesNotMatch(await shownIn(jakub, SETTINGS), /Změny Nastavení/)
    assert.equal((await app.browser().get(CHANGES)).status, 303)
  })
})
