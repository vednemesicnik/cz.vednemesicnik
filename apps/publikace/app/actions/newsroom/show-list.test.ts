import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { rosterPeople, rosterPersonRoles, rosterRoles } from '../../data/schema.generated.ts'
import { seedRoster } from '../../seed-roster.server.ts'
import { createTestApp, seedAdmin, type TestApp, type TestBrowser } from '../../test-app.server.ts'
import { textOf } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'

const MARIE = 'marie@vednemesicnik.test'
const JAKUB = 'jakub@vednemesicnik.test'

/** The app with the seeded roster and Marie, an administrator, signed in. */
async function withRoster(
  run: (app: TestApp, browser: TestBrowser) => Promise<void>,
): Promise<void> {
  let app = await createTestApp()
  try {
    await seedAdmin(app, MARIE)
    await seedRoster(app)
    let browser = app.browser()
    await browser.signInAs(MARIE, 'Marie Horáková')
    await run(app, browser)
  } finally {
    await app.close()
  }
}

/** The names of the listed people, from the links that open them. */
function namesOf(html: string): string[] {
  let cells = html.matchAll(/<div role="cell"[^>]*><a [^>]*\/edit[^>]*>([^<]+)<\/a>/g)
  return [...cells].map(([, name]) => name ?? '')
}

describe('GET /newsroom', () => {
  it('lists who is in the newsroom by the last word of the name, with the counts of both', () =>
    withRoster(async (_app, browser) => {
      let html = await textOf(browser.get('/newsroom'))

      assert.deepEqual(namesOf(html), [
        'Eva Adamová',
        'Ondřej Beneš',
        'Klára Dvořáková',
        'Marie Horáková',
        'Matyáš Kučera',
        'Tereza Malá',
        'Jakub Novák',
      ])
      assert.match(html, /V redakci od/)
      assert.match(html, /1\. 9\. 2023/)
      assert.match(html, /bez role, na webu není/)
      assert.match(html, /href="https:\/\/vednemesicnik\.cz\/editorial-board"/)
      assert.match(html, /bez e-mailu/)
      assert.match(html, /není známo/)
    }))

  it('lists who is outside it, by the address', () =>
    withRoster(async (_app, browser) => {
      let html = await textOf(browser.get('/newsroom?state=former'))

      assert.deepEqual(namesOf(html), [
        'Alžběta Černá',
        'Vojtěch Holub',
        'Jan Říha',
        'Barbora Šimková',
      ])
      assert.match(html, /bez role/)
      assert.doesNotMatch(html, /bez role, na webu není/)
      assert.match(html, /30\. 6\. 2026/)
      assert.match(html, /Vrátit do redakce/)
    }))

  it('finds a person by a name without diacritics, an address or a role, and keeps the search', () =>
    withRoster(async (_app, browser) => {
      assert.deepEqual(namesOf(await textOf(browser.get('/newsroom?q=dvorakova'))), [
        'Klára Dvořáková',
      ])
      assert.deepEqual(namesOf(await textOf(browser.get('/newsroom?q=benes.kresli'))), [
        'Ondřej Beneš',
      ])
      let html = await textOf(browser.get('/newsroom?q=grafik'))
      assert.deepEqual(namesOf(html), ['Tereza Malá'])
      assert.match(html, /\/newsroom\?state=former(&amp;|&)q=grafik/)
    }))

  it('searches while typing within the filter, and by Enter alone shows everybody again', () =>
    withRoster(async (_app, browser) => {
      let html = await textOf(browser.get('/newsroom?state=former&q=holub'))
      let form = /<form action="\/newsroom"[\s\S]*?<\/form>/.exec(html)?.[0] ?? ''
      assert.match(form, /data-search-while-typing=""/)
      assert.match(form, /data-rmx-history="replace"/)
      /* After the field, so that a change of the filter leaves the field and its text alone. */
      assert.match(form, /name="q"[\s\S]*<input name="state" type="hidden" value="former"/)

      /* What the form sends of an emptied field without JavaScript. */
      let cleared = await textOf(browser.get('/newsroom?state=former&q='))
      assert.equal(namesOf(cleared).length, 4)
    }))

  it('says where the search has somebody when this filter has nobody', () =>
    withRoster(async (_app, browser) => {
      let html = await textOf(browser.get('/newsroom?q=holub'))
      assert.match(html, /V redakci nikdo takový není/)
      assert.match(html, /Zobrazit mimo redakci/)
    }))

  it('escapes what was searched for', () =>
    withRoster(async (_app, browser) => {
      let html = await textOf(browser.get('/newsroom?q=%3Cb%3Eahoj'))
      assert.doesNotMatch(html, /<b>ahoj/)
      assert.match(html, /&lt;b&gt;ahoj/)
    }))

  it('offers the roles and the erasure to an administrator only', () =>
    withRoster(async (app, browser) => {
      let administrators = await textOf(browser.get('/newsroom'))
      assert.match(administrators, /Spravovat role/)
      assert.match(administrators, /Odebrat ze soupisky…/)

      let editor = app.browser()
      await editor.signInAs(JAKUB, 'Jakub Novák')
      let html = await textOf(editor.get('/newsroom'))
      assert.match(html, /Přidat člověka/)
      assert.doesNotMatch(html, /Spravovat role/)
      assert.doesNotMatch(html, /Odebrat ze soupisky…/)
    }))

  it('has no import of people', () =>
    withRoster(async (_app, browser) => {
      assert.equal((await browser.get('/newsroom/import')).status, 404)
    }))

  it('starts an administrator with the first role and sends another editor to one', () =>
    withRoster(async (app, browser) => {
      await app.database.query(rosterPeople).delete()
      await app.database.query(rosterRoles).delete()
      let administrators = await textOf(browser.get('/newsroom'))
      assert.match(administrators, /V soupisce nikdo není/)
      assert.match(administrators, /href="\/newsroom\/roles\/new"/)
      assert.doesNotMatch(administrators, /Přidat člověka/)

      let editor = app.browser()
      await editor.signInAs(JAKUB, 'Jakub Novák')
      let html = await textOf(editor.get('/newsroom'))
      assert.match(html, /Role přidává správce\./)
      assert.doesNotMatch(html, /href="\/newsroom\/roles/)
    }))

  it('offers nobody new and no proposals to people without any role', () =>
    withRoster(async (app, browser) => {
      await app.database.query(rosterPersonRoles).delete()
      await app.database.query(rosterRoles).delete()
      for (let path of ['/newsroom', '/newsroom?state=suggested']) {
        let html = await textOf(browser.get(path))
        assert.equal(namesOf(html).length, 7)
        assert.match(html, /Spravovat role/)
        assert.doesNotMatch(html, /Přidat člověka/)
        assert.doesNotMatch(html, /href="[^"]*state=suggested/)
      }
    }))

  it('refuses a proofreader and sends a visitor to sign in', () =>
    withRoster(async (app) => {
      let proofreader = app.browser()
      await proofreader.signInAs(JAKUB, 'Jakub Novák', undefined, {
        isEditor: false,
        isProofreader: true,
      })
      for (let path of ['/newsroom', '/newsroom/new', '/newsroom/roles']) {
        assert.equal((await proofreader.get(path)).status, 403)
        let visitor = await app.browser().get(path)
        assert.equal(visitor.status, 303)
      }
    }))
})
