import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readDialogReturn } from '@vednemesicnik/server-kit/fixtures/dialog-return.ts'
import { readSectionHeadings } from '@vednemesicnik/server-kit/fixtures/section-headings.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { JANA, MARIE, startTestApp, type TestApp, textOf, TOMAS } from '../../test-app.server.ts'

let testApp: TestApp
let marie: ReturnType<TestApp['browser']>

async function addSection(fields: Record<string, string>): Promise<Response> {
  let token = await marie.csrfToken(routes.settings.sections.add.href())
  return marie.post(routes.settings.sections.create.href(), { _csrf: token, ...fields })
}

async function settingsPage(): Promise<string> {
  return textOf(marie.get(routes.settings.index.href()))
}

describe('Settings', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('settings')
    marie = testApp.browser()
    await marie.signIn(MARIE)
  })

  after(async () => {
    await testApp.close()
  })

  it('answers 404 to somebody who does not administer', async () => {
    let jana = testApp.browser()
    await jana.signIn(JANA)

    assert.equal((await jana.get(routes.settings.index.href())).status, 404)
    assert.equal((await jana.get(routes.settings.sections.add.href())).status, 404)
  })

  it('answers 404 at the address it left under /admin, to an administrator too', async () => {
    assert.equal((await marie.get('/admin/settings')).status, 404)
  })

  it('has the sections of who gets in, each named by its heading', async () => {
    assert.deepEqual(readSectionHeadings(await settingsPage()), ['Sekce', 'Správci'])
  })

  it('warns while no section keeps the links, until one is marked', async () => {
    // What concerns the whole page stands over its title (`20c`).
    assert.match(
      await settingsPage(),
      /Odkazy zatím nikdo nemůže upravovat[\s\S]*<h1[^>]*>Nastavení</,
    )

    let saved = await addSection({
      group: 'vsichni@vednemesicnik.test',
      keepsContent: 'on',
      name: 'Spolek',
    })
    assert.equal(saved.status, 303)
    let page = await settingsPage()
    assert.doesNotMatch(page, /Odkazy zatím nikdo nemůže upravovat/)
    assert.match(page, /Spolek/)
  })

  it('refuses a group the membership script does not know', async () => {
    let response = await addSection({ group: 'nikdo@vednemesicnik.test', name: 'Nikdo' })

    assert.equal(response.status, 400)
    assert.match(await response.text(), /Na adrese nikdo@vednemesicnik\.test není žádná skupina\./)
    assert.doesNotMatch(await settingsPage(), /Nikdo/)
  })

  it('tells of a group the membership script stopped knowing, not of a script that is down', async () => {
    await addSection({ group: 'vsichni@vednemesicnik.test', name: 'Spolek' })
    let note = /Na adrese vsichni@/
    assert.doesNotMatch(await settingsPage(), note)

    /* Another administrator each time, for whom no answer is kept yet. */
    let pageOf = async (person: typeof TOMAS): Promise<string> => {
      let token = await marie.csrfToken(routes.settings.index.href())
      let fields = { _csrf: token, email: person.email }
      let added = await marie.post(routes.settings.admins.add.href(), fields)
      assert.equal(added.status, 303)
      let browser = testApp.browser()
      await browser.signIn(person)
      return textOf(browser.get(routes.settings.index.href()))
    }

    testApp.membership.setMode('unknown-group')
    assert.match(await pageOf(TOMAS), note)

    testApp.membership.setMode('unavailable')
    let page = await pageOf(JANA)
    assert.match(page, /Spolek/)
    assert.doesNotMatch(page, note)
  })

  it('refuses a section without a name, and a group off the domain', async () => {
    assert.equal((await addSection({ group: 'vsichni@vednemesicnik.test', name: '' })).status, 400)
    assert.equal((await addSection({ group: 'skupina@external.test', name: 'Venku' })).status, 400)
  })

  it('has no Odebrat on the marked section, and refuses its removal', async () => {
    await addSection({ group: 'vsichni@vednemesicnik.test', keepsContent: 'on', name: 'Spolek' })
    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })

    let page = await settingsPage()
    let ids = [...page.matchAll(/\/settings\/sections\/([0-9a-z]{24})\/edit/g)].map(([, id]) => id)
    assert.equal(ids.length, 2)
    assert.doesNotMatch(page, new RegExp(`/settings/sections/${ids[0]}/remove`))
    assert.match(page, new RegExp(`/settings/sections/${ids[1]}/remove`))
    assert.match(page, />Upravit<span class="vdm-sr-only"> sekci Spolek<\/span>/)
    assert.match(page, />Odebrat<span class="vdm-sr-only"> sekci Redakce<\/span>/)
    assert.match(page, /<ul data-stacks-actions=""/)

    let token = await marie.csrfToken(routes.settings.index.href())
    await marie.post(routes.settings.sections.remove.href({ id: ids[0]! }), { _csrf: token })
    assert.match(await settingsPage(), /Spolek/)
  })

  it('has what opened a dialog, and a heading, for the focus once the dialog is closed', async () => {
    assert.deepEqual(readDialogReturn(await settingsPage(), routes.settings.sections.add.href()), {
      hasHeading: true,
      isDrawn: true,
      openers: ['link'],
    })
  })

  it('answers a counted or unknown ID in an address as Settings itself', async () => {
    for (let unknown of [newRowId(), '1']) {
      for (let href of [
        routes.settings.sections.edit.href({ id: unknown }),
        routes.settings.sections.askRemove.href({ id: unknown }),
        routes.settings.admins.askRemove.href({ id: unknown }),
      ]) {
        let response = await marie.get(href)
        assert.equal(response.status, 303, href)
        assert.equal(response.headers.get('Location'), routes.settings.index.href(), href)
      }
    }
  })

  it('adds an administrator on the domain, who then sees Settings', async () => {
    let token = await marie.csrfToken(routes.settings.index.href())
    let added = await marie.post(routes.settings.admins.add.href(), {
      _csrf: token,
      email: TOMAS.email,
      kind: 'account',
    })
    assert.equal(added.status, 303)

    let tomas = testApp.browser()
    await tomas.signIn(TOMAS)
    assert.equal((await tomas.get(routes.settings.index.href())).status, 200)
  })

  it('offers no Odebrat on one’s own row', async () => {
    assert.doesNotMatch(await settingsPage(), /\/settings\/admins\/[0-9a-z]{24}\/remove/)
  })

  it('sends a form of somebody who lost the role home with a toast', async () => {
    let jana = testApp.browser()
    await jana.signIn(JANA)
    let token = await jana.csrfToken(routes.home.href())

    let response = await jana.post(routes.settings.sections.create.href(), {
      _csrf: token,
      group: 'vsichni@vednemesicnik.test',
      name: 'Spolek',
    })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.home.href())
  })
})
