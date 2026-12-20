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

async function sendNew(browser: Browser, fields: Record<string, string>): Promise<Response> {
  let token = await browser.csrfToken(routes.guides.add.href())
  return browser.post(routes.guides.create.href(), {
    _csrf: token,
    body: 'První týden.',
    intent: 'save',
    key: '',
    title: '',
    visibility: spolek,
    ...fields,
  })
}

async function sendEdit(
  browser: Browser,
  key: string,
  fields: Record<string, string>,
): Promise<Response> {
  let token = await browser.csrfToken(routes.guides.edit.href({ key }))
  return browser.post(routes.guides.update.href({ key }), {
    _csrf: token,
    intent: 'save',
    ...fields,
  })
}

async function page(browser: Browser, href: string): Promise<string> {
  return textOf(browser.get(href))
}

/** The version the edit form of `key` carries. */
async function versionOf(browser: Browser, key: string): Promise<string> {
  let form = await page(browser, routes.guides.edit.href({ key }))
  let match = form.match(/name="version" type="hidden" value="(\d+)"/)
  assert.ok(match, `no version in the form of ${key}`)
  return match[1]!
}

describe('Guides', () => {
  beforeEach(async () => {
    await testApp?.close()
    testApp = await startTestApp('guides')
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

  it('adds a guide, which its page renders and the list and the overview show', async () => {
    let response = await sendNew(marie, {
      body: '# Žádosti\n\nNapište **správci**.',
      key: 'prevzeti-redakce',
      title: 'Převzetí redakce',
      visibility: redakce,
    })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), '/guides/prevzeti-redakce')

    let guide = await page(marie, routes.guides.show.href({ key: 'prevzeti-redakce' }))
    assert.match(guide, /<h2>Žádosti<\/h2>/)
    assert.match(guide, /<strong>správci<\/strong>/)
    assert.match(guide, /Sekce Redakce · upraveno/)
    assert.match(guide, /Návod je přidaný\./)
    assert.match(guide, /Vytvořeno/)

    assert.match(await page(marie, routes.guides.index.href()), /Redakce[\s\S]*Převzetí redakce/)
    assert.match(await page(marie, routes.home.href()), /Návody[\s\S]*Převzetí redakce/)
  })

  it('lets the section read a guide without the buttons, and answers 404 to anybody else', async () => {
    await sendNew(marie, { key: 'redakce', title: 'Redakce', visibility: redakce })
    await sendNew(marie, { key: 'tahak', title: 'Korektorův tahák', visibility: 'shared' })
    let show = routes.guides.show.href({ key: 'redakce' })

    let tomas = await signedIn(TOMAS)
    let read = await page(tomas, show)
    assert.match(read, /První týden\./)
    assert.doesNotMatch(read, /Upravit|Smazat návod/)
    assert.doesNotMatch(await page(tomas, routes.guides.index.href()), /Nový návod/)
    assert.equal((await tomas.get(routes.guides.edit.href({ key: 'redakce' }))).status, 404)
    assert.equal((await tomas.get(routes.guides.add.href())).status, 404)

    let eva = await signedIn(EVA)
    let missing = await eva.get(show)
    assert.equal(missing.status, 404)
    assert.match(await missing.text(), /Tahle stránka není dostupná/)
    assert.equal((await eva.get(routes.guides.show.href({ key: 'nikdy' }))).status, 404)
    let shared = await page(eva, routes.guides.index.href())
    assert.match(shared, /Sdílené odkazem[\s\S]*Korektorův tahák[\s\S]*Sdílený/)
    assert.doesNotMatch(shared, /Redakce/)
  })

  it('previews a guide without storing it, with the key made of the title', async () => {
    let response = await sendNew(marie, {
      body: 'Ahoj <script>alert(1)</script> [zlý](javascript:alert(1))',
      intent: 'preview',
      title: 'Převzetí redakce',
    })
    assert.equal(response.status, 200)
    let form = await response.text()
    assert.match(form, /name="key"[^>]*value="prevzeti-redakce"/)
    assert.match(form, /data-preview-frame/)
    assert.match(form, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
    assert.doesNotMatch(form, /<script>alert|href="javascript:/)
    assert.equal(
      (await marie.get(routes.guides.show.href({ key: 'prevzeti-redakce' }))).status,
      404,
    )
  })

  it('refuses a preview without the form’s token', async () => {
    let response = await marie.post(routes.guides.create.href(), {
      body: 'Text',
      intent: 'preview',
      title: 'Návod',
      visibility: spolek,
    })
    assert.equal(response.status, 403)
  })

  it('refuses what a save may not store, with every value kept', async () => {
    let response = await sendNew(marie, {
      body: 'Viz ![logo](https://external.test/logo.png)',
      key: 'Špatný klíč',
      title: '',
    })
    assert.equal(response.status, 400)
    let form = await response.text()
    assert.match(form, /Opravte 3 chyby ve formuláři/)
    assert.match(form, /Vložte místo obrázku odkaz/)
    assert.match(form, /value="Špatný klíč"/)

    let link = await sendNew(marie, { body: '[ceník](http://external.test)', title: 'Ceník' })
    assert.match(
      await link.text(),
      /U odkazu „ceník“ použijte adresu začínající na https:\/\/ nebo mailto:/,
    )

    for (let visibility of [newRowId(), '1']) {
      let unknown = await sendNew(marie, { key: 'nikam', title: 'Nikam', visibility })
      assert.equal(unknown.status, 400, visibility)
    }

    let long = await sendNew(marie, { body: 'a'.repeat(40_001), title: 'Dlouhý' })
    assert.match(await long.text(), /40[\s\u00a0]000/)

    let offered = await sendNew(marie, { body: '', title: 'Převzetí redakce' })
    let offeredForm = await offered.text()
    assert.match(offeredForm, /name="key"[^>]*value="prevzeti-redakce"/)
    assert.match(offeredForm, /Zkontrolujte klíč doplněný z\snázvu a\suložte návod znovu\./)

    let reserved = await sendNew(marie, { key: 'new', title: 'Nový' })
    assert.equal(reserved.status, 400)

    await sendNew(marie, { key: 'redakce', title: 'Tajný návod Redakce', visibility: redakce })
    let jana = await signedIn(JANA)
    let hidden = await sendNew(jana, { key: 'redakce', title: 'Můj' })
    let hiddenForm = await hidden.text()
    assert.match(hiddenForm, /Tenhle už používá jiný návod\./)
    assert.doesNotMatch(hiddenForm, /Tajný návod/)

    await sendNew(marie, { key: 'tahak', title: 'Korektorův tahák' })
    let taken = await sendNew(marie, { key: 'tahak', title: 'Jiný' })
    assert.equal(taken.status, 400)
    assert.match(await taken.text(), /Tenhle už má návod „Korektorův tahák“/)
  })

  it('saves an edit, and comes back with the guide as it is now when somebody saved first', async () => {
    await sendNew(marie, { key: 'tahak', title: 'Tahák' })
    let version = await versionOf(marie, 'tahak')

    let first = await sendEdit(marie, 'tahak', {
      body: 'Druhá verze.',
      title: 'Tahák',
      version,
      visibility: spolek,
    })
    assert.equal(first.status, 303)

    let jana = await signedIn(JANA)
    let late = await sendEdit(jana, 'tahak', {
      body: 'Janin text.',
      title: 'Tahák',
      version,
      visibility: spolek,
    })
    assert.equal(late.status, 409)
    let form = await late.text()
    assert.match(form, /Vaše změny se neuložily/)
    assert.match(form, /Poslední změna · Marie Horáková · \d+\. \d+\. \d{4} ve?\s\d+:\d{2}/)
    assert.match(form, /Janin text\./)
    assert.match(form, /<textarea[^>]*>Druhá verze\.<\/textarea>/)

    let guide = await page(marie, routes.guides.show.href({ key: 'tahak' }))
    assert.match(guide, /Druhá verze\./)
    assert.match(guide, /Upraveno/)
  })

  it('moves a guide only between places its writer may write', async () => {
    await sendNew(marie, { key: 'tahak', title: 'Tahák', visibility: spolek })
    let jana = await signedIn(JANA)
    let version = await versionOf(jana, 'tahak')
    let refused = await sendEdit(jana, 'tahak', {
      body: 'První týden.',
      title: 'Tahák',
      version,
      visibility: redakce,
    })
    assert.equal(refused.status, 400)

    let shared = await sendEdit(jana, 'tahak', {
      body: 'První týden.',
      title: 'Tahák',
      version,
      visibility: 'shared',
    })
    assert.equal(shared.status, 303)
    assert.match(await page(jana, routes.guides.show.href({ key: 'tahak' })), /Sdíleno odkazem/)
  })

  it('refuses every write of somebody who may only read, and changes nothing', async () => {
    await sendNew(marie, {
      body: 'Původní.',
      key: 'redakce',
      title: 'Redakce',
      visibility: redakce,
    })
    let version = await versionOf(marie, 'redakce')
    let tomas = await signedIn(TOMAS)
    let show = routes.guides.show.href({ key: 'redakce' })
    let token = await tomas.csrfToken(show)

    let edit = await tomas.post(routes.guides.update.href({ key: 'redakce' }), {
      _csrf: token,
      body: 'Přepsáno.',
      intent: 'save',
      title: 'Redakce',
      version,
      visibility: redakce,
    })
    assert.equal(edit.status, 404)
    let remove = await tomas.post(routes.guides.remove.href({ key: 'redakce' }), { _csrf: token })
    assert.equal(remove.status, 404)
    let create = await tomas.post(routes.guides.create.href(), {
      _csrf: token,
      body: 'Nový.',
      intent: 'save',
      key: 'tomasuv',
      title: 'Tomášův',
      visibility: redakce,
    })
    assert.equal(create.status, 404)

    assert.match(await page(marie, show), /Původní\./)
    assert.equal((await marie.get(routes.guides.show.href({ key: 'tomasuv' }))).status, 404)
  })

  it('previews an edit on the version it was drawn with, and no body over the limit', async () => {
    await sendNew(marie, { key: 'tahak', title: 'Tahák' })
    let version = await versionOf(marie, 'tahak')
    let preview = await sendEdit(marie, 'tahak', {
      body: '## Nový nadpis',
      intent: 'preview',
      title: 'Tahák',
      version,
      visibility: spolek,
    })
    assert.equal(preview.status, 200)
    let form = await preview.text()
    assert.match(form, /data-preview-frame[\s\S]*<h2>Nový nadpis<\/h2>/)
    assert.match(form, new RegExp(`name="version" type="hidden" value="${version}"`))
    assert.match(await page(marie, routes.guides.show.href({ key: 'tahak' })), /První týden\./)

    let longTitle = await sendEdit(marie, 'tahak', {
      body: 'Krátký.',
      intent: 'preview',
      title: 'T'.repeat(121),
      version,
      visibility: spolek,
    })
    assert.equal(longTitle.status, 400)
    let titleForm = await longTitle.text()
    assert.doesNotMatch(titleForm, /data-preview-frame/)
    assert.match(titleForm, /Zkraťte název na nejvýš 120 znaků\./)

    let long = await sendNew(marie, {
      body: 'a'.repeat(40_001),
      intent: 'preview',
      title: 'Dlouhý',
    })
    assert.equal(long.status, 400)
    let refused = await long.text()
    assert.doesNotMatch(refused, /data-preview-frame/)
    assert.match(refused, /Zkraťte text na nejvýš 40\s000 znaků\./)
  })

  it('keeps a section that holds a guide in Settings, and counts the guide on its row', async () => {
    await sendNew(marie, { key: 'redakce', title: 'Redakce', visibility: redakce })
    let settings = await page(marie, routes.settings.index.href())
    assert.match(settings, /1\snávod/)
    assert.doesNotMatch(
      settings,
      new RegExp(routes.settings.sections.askRemove.href({ id: redakce }).replaceAll('/', '\\/')),
    )
    let asked = await marie.get(routes.settings.sections.askRemove.href({ id: redakce }))
    assert.equal(asked.status, 303)

    await sendNew(marie, { key: 'tahak', title: 'Tahák', visibility: 'shared' })
    assert.match(await page(marie, routes.settings.index.href()), /každý přihlášený[\s\S]*1\snávod/)
  })

  it('answers a form over its size 413, before anything reads it', async () => {
    let token = await marie.csrfToken(routes.guides.add.href())
    let response = await marie.post(routes.guides.create.href(), {
      _csrf: token,
      body: 'a'.repeat(1_100_000),
      intent: 'preview',
      title: 'Obří',
    })
    assert.equal(response.status, 413)
  })

  it('deletes a guide after the question, and its key is free again', async () => {
    await sendNew(marie, { key: 'tahak', title: 'Tahák', visibility: 'shared' })
    let question = await page(marie, routes.guides.askDelete.href({ key: 'tahak' }))
    assert.match(question, /Smazat návod Tahák\?/)
    assert.match(question, /ani přes sdílený odkaz/)

    let tomas = await signedIn(TOMAS)
    assert.equal((await tomas.get(routes.guides.askDelete.href({ key: 'tahak' }))).status, 404)

    let token = await marie.csrfToken(routes.guides.askDelete.href({ key: 'tahak' }))
    let response = await marie.post(routes.guides.remove.href({ key: 'tahak' }), { _csrf: token })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), '/guides')
    assert.match(await page(marie, routes.guides.index.href()), /Návod Tahák je smazaný\./)
    assert.equal((await marie.get(routes.guides.show.href({ key: 'tahak' }))).status, 404)
    assert.equal((await sendNew(marie, { key: 'tahak', title: 'Tahák' })).status, 303)
  })
})
