import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readSectionHeadings } from '@vednemesicnik/server-kit/fixtures/section-headings.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { EVA, JAKUB, MARIE, startTestApp, type TestApp, textOf } from '../../test-app.server.ts'

let testApp: TestApp

type Browser = ReturnType<TestApp['browser']>

async function signedIn(account = MARIE): Promise<Browser> {
  let browser = testApp.browser()
  await browser.signIn(account)
  return browser
}

/** Sends the add form as the page draws it. */
async function add(browser: Browser, kind: 'account' | 'group', email: string): Promise<Response> {
  let token = await browser.csrfToken(routes.settings.index.href())
  return browser.post(routes.settings.addAccess.href(), { _csrf: token, email, kind })
}

async function settingsHtml(browser: Browser): Promise<string> {
  return textOf(browser.get(routes.settings.index.href()))
}

/** A row's way to its removal, found by a name or an address in the row; `''` without one. */
function removalPath(html: string, kind: 'admins' | 'organiser-groups', who: string): string {
  let rows = html.split('<li')
  let row = rows.find((candidate) => candidate.includes(who)) ?? ''
  let pattern = new RegExp(`/settings/${kind}/([a-z0-9]+)/remove`)
  return pattern.exec(row)?.[0] ?? ''
}

describe('Settings › Přístup (16a, 16b)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('settings')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows the first administrator as their own row, without Odebrat', async () => {
    let html = await settingsHtml(await signedIn())

    assert.match(html, /Marie Horáková/)
    assert.match(html, /\(vy\)/)
    assert.equal(removalPath(html, 'admins', MARIE.email), '')
    assert.match(html, /Jen adresa @vednemesicnik\.test\. Přidaný účet bude správcem\./)
    // No group is listed yet, and the list they would stand in is there all the same.
    assert.match(html, /Skupiny Google/)
    assert.match(html, /Členové těchto skupin mohou zakládat schůzky\./)
  })

  it('has its sections in the order of every app, each named by its heading', async () => {
    assert.deepEqual(readSectionHeadings(await settingsHtml(await signedIn())), [
      'Přístup',
      'Skupiny k pozvání',
      'Kalendář spolku',
      'Účty Schůzek',
      'Úlohy na pozadí',
    ])
  })

  it('sends a signed-in user who does not administer to /, without a word', async () => {
    let browser = await signedIn(EVA)

    let response = await browser.get(routes.settings.index.href())

    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.home.href())
    assert.doesNotMatch(await textOf(browser.get(routes.home.href())), /oprávnění správce/)
  })

  it('adds an administrator, who is listed by address until their first sign-in', async () => {
    let browser = await signedIn()

    let response = await add(browser, 'account', ' Eva.Mala@vednemesicnik.test ')

    assert.equal(response.status, 303)
    let html = await settingsHtml(browser)
    assert.match(html, /eva\.mala@vednemesicnik\.test je správcem\./)
    assert.match(html, />Oprávnění uděleno \d+\. \d+\. \d{4} · od účtu Marie Horáková<\//)
    assert.doesNotMatch(html, /přihlášení dnes|bez přihlášení|První správce/)
    assert.notEqual(removalPath(html, 'admins', 'eva.mala'), '')

    // Her own sign-in names her and makes her an administrator who sees Settings.
    let eva = await signedIn(EVA)
    assert.equal((await eva.get(routes.settings.index.href())).status, 200)
  })

  it('refuses an address off the domain, a duplicate and a non-address at the field', async () => {
    let browser = await signedIn()

    let offDomain = await add(browser, 'account', 'eva@external.test')
    assert.equal(offDomain.status, 400)
    assert.match(await textOf(offDomain), /Použijte adresu na doméně spolku\./)

    let duplicate = await add(browser, 'account', MARIE.email)
    assert.equal(duplicate.status, 400)
    assert.match(
      await textOf(duplicate),
      /Účet marie\.horakova@vednemesicnik\.test už je přidaný\./,
    )

    let invalid = await add(browser, 'group', 'vybor')
    assert.equal(invalid.status, 400)
    let html = await textOf(invalid)
    assert.match(html, /Zadejte platnou e-mailovou adresu\./)
    assert.match(html, /checked name="kind" value="group"/)
  })

  it('adds a group by its name, or by its address while the service has none', async () => {
    let browser = await signedIn()

    await add(browser, 'group', 'vybor@vednemesicnik.test')
    let html = await settingsHtml(browser)
    assert.match(html, /Přidána skupina „Výbor spolku“\./)
    assert.notEqual(removalPath(html, 'organiser-groups', 'Výbor spolku'), '')

    await add(browser, 'group', 'redakcni-rada@vednemesicnik.test')
    assert.match(await settingsHtml(browser), /Přidána skupina redakcni-rada@vednemesicnik\.test\./)

    let duplicate = await add(browser, 'group', 'vybor@vednemesicnik.test')
    assert.match(await textOf(duplicate), /Skupina vybor@vednemesicnik\.test už je přidaná\./)
  })

  it('refuses a group the service does not know, or cannot answer for', async () => {
    let browser = await signedIn()

    let unknown = await add(browser, 'group', 'neznama@vednemesicnik.test')
    assert.equal(unknown.status, 400)
    assert.match(
      await textOf(unknown),
      /Zkontrolujte adresu\. Na adrese neznama@vednemesicnik\.test není žádná skupina\./,
    )

    testApp.membership.setMode('unavailable')
    let unavailable = await add(browser, 'group', 'vybor@vednemesicnik.test')
    assert.equal(unavailable.status, 400)
    assert.match(await textOf(unavailable), /Členství teď nelze ověřit\./)
    assert.doesNotMatch(await settingsHtml(browser), /Výbor spolku/)
  })

  it('lets the members of a group organise from the next page on, and no longer once it is removed', async () => {
    let marie = await signedIn()
    let jakub = await signedIn(JAKUB)
    let newMeeting = async () => (await jakub.get(routes.meetings.new.href())).status
    assert.equal(await newMeeting(), 403)

    await add(marie, 'group', 'vybor@vednemesicnik.test')
    assert.equal(await newMeeting(), 200)

    let path = removalPath(await settingsHtml(marie), 'organiser-groups', 'vybor@')
    await marie.post(path, { _csrf: await marie.csrfToken(path) })
    assert.equal(await newMeeting(), 403)
  })

  it('removes an administrator through the dialog, and they stay a user', async () => {
    let browser = await signedIn()
    await add(browser, 'account', EVA.email)
    let path = removalPath(await settingsHtml(browser), 'admins', EVA.email)

    let question = await textOf(browser.get(path))
    assert.match(question, /Odebrat správce\?/)
    assert.match(question, /Přihlásit se a hlasovat může dál\./)
    assert.match(question, /autofocus/)

    let token = await browser.csrfToken(path)
    let response = await browser.post(path, { _csrf: token })
    assert.equal(response.headers.get('Location'), routes.settings.index.href())
    assert.doesNotMatch(await settingsHtml(browser), /eva\.mala/)

    let eva = await signedIn(EVA)
    assert.equal((await eva.get(routes.home.href())).status, 200)
    assert.equal((await eva.get(routes.settings.index.href())).status, 303)
  })

  it('keeps the last administrator and one’s own row, whatever is posted', async () => {
    let browser = await signedIn()
    await add(browser, 'account', EVA.email)
    let html = await settingsHtml(browser)
    let evaPath = removalPath(html, 'admins', EVA.email)
    let eva = await signedIn(EVA)
    let ownPath = removalPath(await settingsHtml(eva), 'admins', MARIE.email)
    assert.notEqual(ownPath, '')

    // No question for one's own row, and the post changes nothing.
    assert.equal((await browser.get(ownPath)).status, 303)
    let token = await browser.csrfToken(routes.settings.index.href())
    await browser.post(ownPath, { _csrf: token })
    assert.match(await settingsHtml(browser), /\(vy\)/)

    // Eva removes Marie, and then cannot remove herself, the last one.
    let evaToken = await eva.csrfToken(routes.settings.index.href())
    await eva.post(ownPath, { _csrf: evaToken })
    let evaHtml = await settingsHtml(eva)
    assert.doesNotMatch(evaHtml, /marie\.horakova/)
    assert.match(evaHtml, /Eva Malá/)
    assert.equal(removalPath(evaHtml, 'admins', 'Eva Malá'), '')
    await eva.post(evaPath, { _csrf: evaToken })
    assert.equal((await eva.get(routes.settings.index.href())).status, 200)
  })

  it('refuses a change from someone who lost the role meanwhile, on / with the toast', async () => {
    let marie = await signedIn()
    await add(marie, 'account', EVA.email)
    let eva = await signedIn(EVA)
    let evaToken = await eva.csrfToken(routes.settings.index.href())

    let path = removalPath(await settingsHtml(marie), 'admins', EVA.email)
    await marie.post(path, { _csrf: await marie.csrfToken(path) })

    let response = await eva.post(routes.settings.addAccess.href(), {
      _csrf: evaToken,
      email: JAKUB.email,
      kind: 'account',
    })
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), routes.home.href())
    assert.match(
      await textOf(eva.get(routes.home.href())),
      /Už nemáte oprávnění správce\. Změna se neuložila\./,
    )
    assert.doesNotMatch(await settingsHtml(marie), /jakub\.novak/)
  })

  it('removes an organiser group through its dialog', async () => {
    let browser = await signedIn()
    await add(browser, 'group', 'vybor@vednemesicnik.test')
    let settings = await settingsHtml(browser)
    assert.match(settings, />Odebrat<span class="vdm-sr-only"> skupinu Výbor spolku<\/span>/)
    let path = removalPath(settings, 'organiser-groups', 'Výbor spolku')

    let question = await textOf(browser.get(path))
    assert.match(question, /Odebrat skupinu\?/)
    assert.match(question, /Odebíráte poslední skupinu v seznamu\./)

    await add(browser, 'group', 'redakcni-rada@vednemesicnik.test')
    question = await textOf(browser.get(path))
    assert.match(question, /Kdo je členem další skupiny v tomto seznamu/)

    await browser.post(path, { _csrf: await browser.csrfToken(path) })
    assert.doesNotMatch(await settingsHtml(browser), /Výbor spolku/)
  })

  it('shows Nastavení in the panel to an administrator alone', async () => {
    let marie = await signedIn()
    let eva = await signedIn(EVA)
    let settingsLink = /href="\/settings"/

    assert.match(await textOf(marie.get(routes.home.href())), settingsLink)
    assert.doesNotMatch(await textOf(eva.get(routes.home.href())), settingsLink)
  })
})
