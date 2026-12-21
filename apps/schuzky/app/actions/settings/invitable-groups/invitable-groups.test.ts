import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../../routes.ts'
import { EVA, MARIE, startTestApp, type TestApp, textOf } from '../../../test-app.server.ts'

const SETTINGS_PATH = routes.settings.index.href()
const BACK = `${SETTINGS_PATH}#invitable-groups`

let testApp: TestApp

type Browser = ReturnType<TestApp['browser']>

/** Marie in Settings, with the app's account connected unless told otherwise. */
async function administrator({ isConnected = true } = {}): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(MARIE)
  if (isConnected) {
    let token = await browser.csrfToken(SETTINGS_PATH)
    let toGoogle = await browser.post(routes.settings.account.connect.href(), { _csrf: token })
    await browser.get(toGoogle.headers.get('Location') ?? '')
  }
  return browser
}

/** The part of the page from its heading to the next one. */
function sectionOf(html: string): string {
  let from = html.slice(html.indexOf('id="invitable-groups"'))
  return from.slice(0, from.indexOf('</section>'))
}

async function section(browser: Browser): Promise<string> {
  return sectionOf(await textOf(browser.get(SETTINGS_PATH)))
}

async function add(browser: Browser, email: string): Promise<Response> {
  let token = await browser.csrfToken(SETTINGS_PATH)
  return browser.post(routes.settings.invitableGroups.add.href(), { _csrf: token, email })
}

/** The refused form's part, after the checks every refusal of it shares. */
async function refused(browser: Browser, email: string): Promise<string> {
  let response = await add(browser, email)
  assert.equal(response.status, 400)
  let html = sectionOf(await textOf(response))
  assert.match(html, new RegExp(`value="${email.replaceAll('.', '\\.')}"`))
  assert.match(html, /<input [^>]*autofocus/)
  return html
}

async function removeGroup(browser: Browser, who: string): Promise<Response> {
  let html = await section(browser)
  let row = html.split('<li').find((candidate) => candidate.includes(who)) ?? ''
  let path = /\/settings\/invitable-groups\/[a-z0-9]+\/remove/.exec(row)?.[0] ?? ''
  return browser.post(path, { _csrf: await browser.csrfToken(SETTINGS_PATH) })
}

describe('Settings › Skupiny k pozvání (16a, 16f, 16g)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('invitable-groups')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('adds a group whose members can be read, by its name, and removes it without asking', async () => {
    let marie = await administrator()

    let added = await add(marie, ' Sefredakce@vednemesicnik.test ')
    assert.equal(added.status, 303)
    assert.equal(added.headers.get('Location'), BACK)
    let page = await textOf(marie.get(SETTINGS_PATH))
    assert.match(page, /Přidána skupina „Šéfredakce“\./)
    assert.match(sectionOf(page), /sefredakce@vednemesicnik\.test/)

    let removed = await removeGroup(marie, 'Šéfredakce')
    assert.equal(removed.headers.get('Location'), BACK)
    page = await textOf(marie.get(SETTINGS_PATH))
    assert.match(page, /Skupina „Šéfredakce“ se v Nové schůzce už nenabízí\./)
    assert.doesNotMatch(sectionOf(page), /Šéfredakce/)
  })

  it('refuses what Google shows no group for, with the note the field is described by', async () => {
    let marie = await administrator()
    for (let email of ['vedeni@vednemesicnik.test', 'preklep@vednemesicnik.test', EVA.email]) {
      let html = await refused(marie, email)
      assert.match(html, /Buď nepatří skupině, nebo členy skupiny nevidí celá doména\./)
      assert.match(html, /Když je skupina zavřená/)
      assert.match(html, /aria-describedby="[^"]* invitable-group-note-[^"]+"/)
    }
    assert.doesNotMatch(await section(marie), /vedeni@|preklep@/)
  })

  it('names the closed group nested in the one refused', async () => {
    let html = await refused(await administrator(), 'vsichni@vednemesicnik.test')
    assert.match(html, /patří i skupina vedeni@vednemesicnik\.test\. Její členy nevidí/)
    assert.match(html, /Skupina uvnitř je zavřená/)
  })

  it('refuses a wrong address and a duplicate without asking the directory', async () => {
    let marie = await administrator()
    testApp.directory.setMode('unavailable')
    assert.match(await refused(marie, 'rada@external.test'), /Použijte adresu na doméně spolku\./)
    assert.match(await refused(marie, 'rada'), /Zadejte platnou e-mailovou adresu\./)
    assert.match(
      await refused(marie, 'web@vednemesicnik.test'),
      /Skupina web@vednemesicnik\.test už je přidaná\./,
    )
  })

  it('says the directory is down and nothing of the group while it does not answer', async () => {
    let marie = await administrator()
    testApp.directory.setMode('unavailable')
    let html = await refused(marie, 'sefredakce@vednemesicnik.test')
    assert.match(html, /Adresář spolku teď není dostupný\./)
    assert.doesNotMatch(html, /data-callout/)
  })

  it('says the account is gone, over the page too, when asking found it out', async (testContext) => {
    let marie = await administrator()
    testContext.mock.method(testApp.directory.directory, 'members', async () => {
      testApp.consent.revokeTokens()
      await testApp.app.refreshAccount()
      return { status: 'unavailable' }
    })
    let response = await add(marie, 'sefredakce@vednemesicnik.test')
    let page = await textOf(response)
    assert.match(sectionOf(page), /Připojte nejdřív účet schuzky\.app@\./)
    assert.match(page, /href="#accounts"[^>]*>Přejít k účtu/)
  })

  it('draws no form without a connected account, and still removes', async () => {
    let marie = await administrator({ isConnected: false })
    let html = await section(marie)
    assert.match(html, /až bude připojený účet schuzky\.app@\./)
    assert.doesNotMatch(html, /name="email"/)

    // A form drawn before the account was disconnected keeps what was typed.
    assert.match(
      await refused(marie, 'sefredakce@vednemesicnik.test'),
      /Připojte nejdřív účet schuzky\.app@\./,
    )

    for (let name of ['Redakční rada', 'Redakce webu', 'Korektury']) await removeGroup(marie, name)
    assert.match(await section(marie), /Zatím žádná\. Pozvat jde jen jednotlivé lidi\./)
  })

  it('opens the form of Přístup on a group while none may create meetings', async () => {
    let marie = await administrator()
    let html = await textOf(marie.get(SETTINGS_PATH))
    assert.match(html, /Dokud nějakou nepřidáte, nemůže schůzku založit nikdo, ani správce\./)
    assert.match(html, /checked name="kind" value="group"/)

    await marie.post(routes.settings.addAccess.href(), {
      _csrf: await marie.csrfToken(SETTINGS_PATH),
      email: 'vybor@vednemesicnik.test',
      kind: 'group',
    })
    html = await textOf(marie.get(SETTINGS_PATH))
    assert.doesNotMatch(html, /nemůže schůzku založit nikdo/)
    assert.match(html, /checked name="kind" value="account"/)
  })

  it('lets nobody but an administrator change the list', async () => {
    let eva = testApp.browser()
    await eva.signIn(EVA)
    let token = await eva.csrfToken(routes.home.href())
    let adding = routes.settings.invitableGroups.add.href()
    let removing = routes.settings.invitableGroups.remove.href({ id: '1' })
    for (let path of [adding, removing]) {
      let response = await eva.post(path, { _csrf: token, email: 'sefredakce@vednemesicnik.test' })
      assert.equal(response.headers.get('Location'), routes.home.href())
    }
    let html = await section(await administrator())
    assert.doesNotMatch(html, /Šéfredakce/)
    assert.equal(html.split('<li').length - 1, 3)
  })

  it('adds nothing for an administrator who lost the role while Google was asked', async (testContext) => {
    let marie = await administrator()
    await marie.post(routes.settings.addAccess.href(), {
      _csrf: await marie.csrfToken(SETTINGS_PATH),
      email: EVA.email,
      kind: 'account',
    })
    let eva = testApp.browser()
    await eva.signIn(EVA)
    let adding = await eva.csrfToken(SETTINGS_PATH)
    let row = /\/settings\/admins\/[a-z0-9]+\/remove/.exec(await textOf(marie.get(SETTINGS_PATH)))
    testContext.mock.method(testApp.directory.directory, 'members', async () => {
      await marie.post(row?.[0] ?? '', { _csrf: await marie.csrfToken(SETTINGS_PATH) })
      return { members: [], name: 'Šéfredakce', status: 'ok' }
    })
    let response = await eva.post(routes.settings.invitableGroups.add.href(), {
      _csrf: adding,
      email: 'sefredakce@vednemesicnik.test',
    })
    assert.equal(response.headers.get('Location'), routes.home.href())
    assert.doesNotMatch(await section(marie), /Šéfredakce/)
  })
})
