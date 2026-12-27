import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { MembershipAnswer } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { unknownGroupsOf } from '@vednemesicnik/ui/public/unknown-groups-of.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { now } from '../../domain/time.ts'
import { textOf } from '../../plain-text.ts'
import { routes } from '../../routes.ts'
import { createTestApp, seedAdmin, type TestApp, type TestBrowser } from '../../test-app.server.ts'

const SETTINGS = routes.settings.index.href()
const CHECK = routes.settings.checkGroups.href()
const PROOFREADERS_DIALOG = routes.settings.askProofreaders.href()
/** The island that asks, mounted on the page. */
const ISLAND = '/unknown-groups-check/component.tsx'

const MARIE = 'marie@vednemesicnik.test'
const JAKUB = 'jakub@vednemesicnik.test'
const BOARD = 'vybor@vednemesicnik.test'
const PROOFREADERS = 'korektura@vednemesicnik.test'

const BOARD_NOTE =
  'Požádejte správce domény o povolení ověřování členství ve skupině vybor@vednemesicnik.test. Bez ověření členství tato skupina nezajistí přístup k Publikaci.'
const PROOFREADERS_NOTE =
  'Pokud je to adresa skupiny, požádejte správce domény o povolení ověřování členství ve skupině korektura@vednemesicnik.test. Dokud nebude možné ověřit členství, samotné členství ve skupině k přístupu nestačí.'

let app: TestApp
/** Every group the service was asked about. */
let asked: string[]

function answers(group: string, answer: MembershipAnswer): void {
  app.setMembership(group, () => {
    asked.push(group)
    return answer
  })
}

async function signedIn(email: string, name: string): Promise<TestBrowser> {
  let browser = app.browser()
  await browser.signInAs(email, name)
  return browser
}

async function settingsHtml(browser: TestBrowser): Promise<string> {
  return (await browser.get(SETTINGS)).text()
}

/** The opening tag of a group's note, or `null` where the page has none. */
function noteTag(html: string, group: string): string | null {
  return new RegExp(`<div[^>]*data-unknown-group="${group}"[^>]*>`).exec(html)?.[0] ?? null
}

/** What the page's island asks once the page stands, read as it reads the answer. */
async function check(browser: TestBrowser): Promise<readonly unknown[]> {
  let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(await settingsHtml(browser))?.[1]
  let response = await browser.post(CHECK, { _csrf: csrf ?? '' })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  return unknownGroupsOf(await response.json())
}

describe('settings, the groups the membership service does not know', () => {
  /* Marie administers; Jakub is a named account. A group and the proofreaders' address are listed. */
  beforeEach(async () => {
    asked = []
    app = await createTestApp()
    await seedAdmin(app, MARIE)
    await app.directory.addAccount(MARIE, JAKUB, now())
    await app.directory.addGroup(MARIE, BOARD, 'Výbor redakce', now())
    let marie = await signedIn(MARIE, 'Marie Horáková')
    await marie.post(PROOFREADERS_DIALOG, { email: PROOFREADERS }, PROOFREADERS_DIALOG)
    answers(BOARD, { status: 'unknown-group' })
    answers(PROOFREADERS, { status: 'unknown-group' })
  })

  afterEach(async () => {
    await app.close()
  })

  it('draws Nastavení with hidden notes, without asking the service', async () => {
    let marie = await signedIn(MARIE, 'Marie Horáková')
    let html = await settingsHtml(marie)

    assert.deepEqual(asked, [])
    assert.ok(html.includes(ISLAND))
    assert.ok(html.includes(CHECK))
    let text = textOf(html).replaceAll('\u00a0', ' ')
    assert.ok(text.includes(BOARD_NOTE))
    assert.ok(text.includes(PROOFREADERS_NOTE))
    for (let group of [BOARD, PROOFREADERS]) {
      assert.match(noteTag(html, group) ?? '', /\shidden(=""|\s|>)/)
    }
  })

  it('names an unknown group and an unknown address, and neither once the service knows them', async () => {
    let marie = await signedIn(MARIE, 'Marie Horáková')
    assert.deepEqual(await check(marie), [BOARD, PROOFREADERS])
    assert.deepEqual(asked, [BOARD, PROOFREADERS])

    answers(BOARD, { displayName: null, groupName: 'Výbor redakce', status: 'member' })
    answers(PROOFREADERS, { groupName: null, status: 'not-member' })
    assert.deepEqual(await check(marie), [])
  })

  it('says nothing about a group while the service does not answer', async () => {
    answers(BOARD, { status: 'unavailable' })
    answers(PROOFREADERS, { status: 'unavailable' })

    assert.deepEqual(await check(await signedIn(MARIE, 'Marie Horáková')), [])
  })

  it('tells an editor who does not administer about the proofreaders’ address alone', async () => {
    let jakub = await signedIn(JAKUB, 'Jakub Novák')
    assert.equal(noteTag(await settingsHtml(jakub), BOARD), null)

    assert.deepEqual(await check(jakub), [PROOFREADERS])
    assert.deepEqual(asked, [PROOFREADERS])
  })

  it('keeps the toast a save lands on', async () => {
    let marie = await signedIn(MARIE, 'Marie Horáková')
    await marie.post(PROOFREADERS_DIALOG, { email: PROOFREADERS }, PROOFREADERS_DIALOG)
    let html = await settingsHtml(marie)

    assert.ok(textOf(html).includes('Adresa korektorů je uložená.'))
    assert.ok(html.includes(ISLAND))
  })

  it('asks nothing under a dialog or on a form drawn again', async () => {
    let marie = await signedIn(MARIE, 'Marie Horáková')
    let pages = [
      await marie.get(PROOFREADERS_DIALOG),
      await marie.post(PROOFREADERS_DIALOG, { email: '' }, PROOFREADERS_DIALOG),
      await marie.post(routes.settings.addAccess.href(), { email: 'nekdo', kind: 'account' }),
    ]

    for (let page of pages) assert.ok(!(await page.text()).includes(ISLAND))
    assert.deepEqual(asked, [])
  })

  it('asks nothing where nothing is listed', async () => {
    let empty = await createTestApp()
    try {
      await seedAdmin(empty, MARIE)
      let marie = empty.browser()
      await marie.signInAs(MARIE, 'Marie Horáková')
      assert.ok(!(await settingsHtml(marie)).includes(ISLAND))
    } finally {
      await empty.close()
    }
  })
})
