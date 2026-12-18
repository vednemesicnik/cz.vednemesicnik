import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import {
  EVA,
  JANA,
  MARIE,
  startTestApp,
  type TestApp,
  textOf,
  TOMAS,
} from '../../test-app.server.ts'

type Browser = ReturnType<TestApp['browser']>

let testApp: TestApp
let marie: Browser
/** The section of `sefredaktorstvo@` (Marie, Tomáš) and of `vsichni@` (Marie, Jana), the keeper. */
let redakce: string
let spolek: string

async function signedIn(account: typeof MARIE): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

async function addSection(fields: Record<string, string>): Promise<void> {
  let token = await marie.csrfToken(routes.settings.sections.add.href())
  let response = await marie.post(routes.settings.sections.create.href(), {
    _csrf: token,
    ...fields,
  })
  assert.equal(response.status, 303)
}

async function addLink(browser: Browser, fields: Record<string, string>): Promise<Response> {
  let token = await browser.csrfToken(routes.links.index.href())
  return browser.post(routes.links.create.href(), {
    _csrf: token,
    description: '',
    ...fields,
  })
}

async function linksPage(browser: Browser, query = ''): Promise<string> {
  return textOf(browser.get(`${routes.links.index.href()}${query}`))
}

/** The ids of the links a page shows, in its order. */
function linkIds(page: string): string[] {
  return [...page.matchAll(/id="link-([0-9a-z]{24})"/g)].map(([, id]) => id!)
}

/** The value of a hidden field in the form whose action is `action`. */
function hiddenValue(page: string, action: string, name: string): string {
  let form = page.slice(page.indexOf(`action="${action}"`))
  let match = form.match(new RegExp(`name="${name}" type="hidden" value="([^"]*)"`))
  assert.ok(match, `no ${name} in the form of ${action}`)
  return match[1]!
}

describe('Links', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('links')
    marie = await signedIn(MARIE)
    await addSection({ group: 'sefredaktorstvo@vednemesicnik.test', name: 'Redakce' })
    await addSection({ group: 'vsichni@vednemesicnik.test', keepsContent: 'on', name: 'Spolek' })
    let settings = await textOf(marie.get(routes.settings.index.href()))
    ;[redakce, spolek] = [
      ...settings.matchAll(/\/admin\/settings\/sections\/([0-9a-z]{24})\/edit/g),
    ].map(([, id]) => id!)
  })

  after(async () => {
    await testApp.close()
  })

  it('adds a link at the end of its section, which a reader sees without the buttons', async () => {
    let first = await addLink(marie, {
      label: 'Publikace',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    })
    assert.equal(first.status, 303)
    await addLink(marie, {
      description: 'Podklady k vydání',
      label: 'Redakční složka',
      section: redakce,
      url: 'https://drive.google.com/drive/folders/redakce',
    })

    let page = await linksPage(marie)
    assert.match(page, /Publikace[\s\S]*Redakční složka/)
    assert.match(page, /Disk Google/)
    assert.match(page, /Přidán odkaz Redakční složka\./)

    let tomas = await signedIn(TOMAS)
    let read = await linksPage(tomas)
    assert.match(read, /Redakční složka/)
    assert.doesNotMatch(read, /Upravit|Odebrat|Přidat odkaz|Seřadit/)

    let overview = await textOf(tomas.get(routes.home.href()))
    assert.match(overview, /Redakční složka/)
    assert.doesNotMatch(overview, /Spravovat/)
    assert.match(await textOf(marie.get(routes.home.href())), /Spravovat/)
  })

  it('shows Pro všechny to everybody, also in no group, and a section only to its group', async () => {
    await addLink(marie, {
      label: 'Slack spolku',
      section: 'everyone',
      url: 'https://slack.external.test/',
    })
    await addLink(marie, {
      label: 'Publikace',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    })

    let eva = await signedIn(EVA)
    let overview = await textOf(eva.get(routes.home.href()))
    assert.match(overview, /Pro všechny[\s\S]*Slack spolku/)
    assert.doesNotMatch(overview, /Publikace/)
    let page = await linksPage(eva)
    assert.match(page, /Slack spolku/)
    assert.doesNotMatch(page, /Redakce|Přidat odkaz/)
  })

  it('lets a member of the association keep only the sections they are in, and Pro všechny', async () => {
    let jana = await signedIn(JANA)
    assert.equal(
      (
        await addLink(jana, {
          label: 'Úkoly',
          section: spolek,
          url: 'https://ukoly.vednemesicnik.test/',
        })
      ).status,
      303,
    )
    assert.equal(
      (
        await addLink(jana, {
          label: 'Slack',
          section: 'everyone',
          url: 'https://slack.external.test/',
        })
      ).status,
      303,
    )
    assert.equal(
      (await addLink(jana, { label: 'Cizí', section: redakce, url: 'https://cizi.external.test/' }))
        .status,
      400,
    )

    let tomas = await signedIn(TOMAS)
    assert.equal((await tomas.get(routes.links.add.href())).status, 404)
    let jeho = await addLink(tomas, {
      label: 'Nic',
      section: redakce,
      url: 'https://nic.external.test/',
    })
    assert.equal(jeho.status, 404)
  })

  it('answers 404 to an edit of a link the person may not keep, as to one that does not exist', async () => {
    await addLink(marie, {
      label: 'Publikace',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    })
    let [id] = linkIds(await linksPage(marie))

    let jana = await signedIn(JANA)
    assert.equal((await jana.get(routes.links.edit.href({ id: id! }))).status, 404)
    for (let unknown of [newRowId(), '1']) {
      assert.equal((await marie.get(routes.links.edit.href({ id: unknown }))).status, 404)
    }
    let token = await jana.csrfToken(routes.links.index.href())
    let removed = await jana.post(routes.links.remove.href({ id: id! }), {
      _csrf: token,
      version: '1',
    })
    assert.equal(removed.status, 404)
    assert.match(await linksPage(marie), /Publikace/)
  })

  it('refuses an address that is not https and a missing label, at their fields', async () => {
    let response = await addLink(marie, {
      label: '',
      section: redakce,
      url: 'http://publikace.vednemesicnik.test/',
    })

    assert.equal(response.status, 400)
    let page = await textOf(response)
    assert.match(page, /Napište popisek/)
    assert.match(page, /https:\/\//)
    assert.deepEqual(linkIds(await linksPage(marie)), [])
  })

  it('saves an edit on the version it was drawn with, and refuses it after another change', async () => {
    await addLink(marie, {
      label: 'Publikace',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    })
    let [id] = linkIds(await linksPage(marie))
    let edit = routes.links.update.href({ id: id! })
    let dialog = await textOf(marie.get(routes.links.edit.href({ id: id! })))
    let token = hiddenValue(dialog, edit, '_csrf')
    let version = hiddenValue(dialog, edit, 'version')
    let fields = {
      _csrf: token,
      description: '',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    }

    assert.equal((await marie.post(edit, { ...fields, label: 'Publikace 2', version })).status, 303)
    let stale = await marie.post(edit, { ...fields, label: 'Publikace 3', version })
    assert.equal(stale.status, 303)

    let page = await linksPage(marie)
    assert.match(page, /Publikace 2/)
    assert.doesNotMatch(page, /Publikace 3/)
    assert.match(page, /data-toast/)
  })

  it('moves a link within its section from the order seen, and refuses an order that changed', async () => {
    for (let label of ['Jedna', 'Dva', 'Tři']) {
      await addLink(marie, {
        label,
        section: redakce,
        url: `https://${label.toLowerCase()}.external.test/`,
      })
    }
    let ordering = await linksPage(marie, `?order=${redakce}`)
    let [first, second] = linkIds(ordering)
    let move = routes.links.move.href({ id: first! })
    let token = hiddenValue(ordering, move, '_csrf')
    let seen = hiddenValue(ordering, move, 'seen')

    let moved = await marie.post(move, { _csrf: token, direction: 'down', seen })
    assert.equal(moved.status, 303)
    assert.match(
      moved.headers.get('Location') ?? '',
      new RegExp(`\\?order=${redakce}#link-${first}`),
    )
    assert.deepEqual(linkIds(await linksPage(marie)).slice(0, 2), [second, first])

    let stale = await marie.post(move, { _csrf: token, direction: 'down', seen })
    assert.equal(stale.status, 303)
    assert.deepEqual(linkIds(await linksPage(marie)).slice(0, 2), [second, first])
  })

  it('removes a link without a question, and brings it back from the toast', async () => {
    await addLink(marie, {
      label: 'Publikace',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    })
    let page = await linksPage(marie)
    let [id] = linkIds(page)
    let remove = routes.links.remove.href({ id: id! })

    let removed = await marie.post(remove, {
      _csrf: hiddenValue(page, remove, '_csrf'),
      version: hiddenValue(page, remove, 'version'),
    })
    assert.equal(removed.status, 303)
    let after = await linksPage(marie)
    assert.deepEqual(linkIds(after), [])
    let restore = routes.links.restore.href({ id: id! })
    assert.match(after, /Odkaz Publikace je odebraný/)
    assert.match(after, new RegExp(`action="${restore}"`))

    let restored = await marie.post(restore, { _csrf: hiddenValue(after, restore, '_csrf') })
    assert.equal(restored.status, 303)
    assert.deepEqual(linkIds(await linksPage(marie)), [id])
  })

  it('answers a restore of a link the person may not keep as one already deleted', async () => {
    await addLink(marie, {
      label: 'Publikace',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    })
    let page = await linksPage(marie)
    let [id] = linkIds(page)
    let remove = routes.links.remove.href({ id: id! })
    await marie.post(remove, {
      _csrf: hiddenValue(page, remove, '_csrf'),
      version: hiddenValue(page, remove, 'version'),
    })

    let jana = await signedIn(JANA)
    let token = await jana.csrfToken(routes.links.index.href())
    for (let target of [id!, '9999']) {
      let response = await jana.post(routes.links.restore.href({ id: target }), { _csrf: token })
      assert.equal(response.status, 303)
      assert.match(await linksPage(jana), /Odkaz už vrátit nejde\./)
    }
    assert.deepEqual(linkIds(await linksPage(marie)), [])
  })

  it('refuses a form without its token', async () => {
    let response = await marie.post(routes.links.create.href(), {
      label: 'Publikace',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    })
    assert.equal(response.status, 403)
  })

  it('counts the links in Settings, where a section with links cannot be removed', async () => {
    await addLink(marie, {
      label: 'Publikace',
      section: redakce,
      url: 'https://publikace.vednemesicnik.test/',
    })
    await addLink(marie, {
      label: 'Slack',
      section: 'everyone',
      url: 'https://slack.external.test/',
    })

    let settings = await textOf(marie.get(routes.settings.index.href()))
    assert.match(settings, /1 odkaz/)
    assert.doesNotMatch(settings, new RegExp(`/admin/settings/sections/${redakce}/remove`))

    let token = await marie.csrfToken(routes.settings.index.href())
    let refused = await marie.post(routes.settings.sections.remove.href({ id: redakce }), {
      _csrf: token,
    })
    assert.equal(refused.status, 303)
    let after = await textOf(marie.get(routes.settings.index.href()))
    assert.match(after, /Nejdřív je potřeba ze sekce Redakce odebrat všechny odkazy\./)
    assert.match(after, /Redakce/)
  })

  it('answers a form over its size 413, before anything reads it', async () => {
    let response = await addLink(marie, {
      label: 'a'.repeat(70_000),
      section: 'everyone',
      url: 'https://slack.external.test/',
    })
    assert.equal(response.status, 413)
  })
})
