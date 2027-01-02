import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { FAKE_CALENDAR_ID } from '../../../calendar/fake-calendar.server.ts'
import { routes } from '../../../routes.ts'
import { EVA, MARIE, startTestApp, type TestApp, textOf } from '../../../test-app.server.ts'

const SETTINGS_PATH = routes.settings.index.href()
const DIALOG_PATH = routes.settings.calendar.ask.href()
const BACK = `${SETTINGS_PATH}#calendar`
const ACCOUNTS = `${SETTINGS_PATH}#accounts`
const EVENTS_ID = 'akce-spolku@group.calendar.vednemesicnik.test'
const MAILBOX_ID = 'schuzky@vednemesicnik.test'
const TRIAL_ID = 'zkusebni@group.calendar.vednemesicnik.test'
const SAME_NAME_ID =
  'c_0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9@group.calendar.vednemesicnik.test'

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

async function section(browser: Browser): Promise<string> {
  let html = await textOf(browser.get(SETTINGS_PATH))
  let from = html.slice(html.indexOf('id="calendar"'))
  return from.slice(0, from.indexOf('</section>'))
}

/** The dialog alone, without the page under it. */
async function dialogOf(response: Response | Promise<Response>): Promise<string> {
  let html = await textOf(response)
  return html.slice(html.lastIndexOf('role="dialog"'))
}

async function pick(browser: Browser, calendar?: string): Promise<Response> {
  let _csrf = await browser.csrfToken(SETTINGS_PATH)
  return browser.post(DIALOG_PATH, calendar === undefined ? { _csrf } : { _csrf, calendar })
}

async function check(browser: Browser): Promise<{ name: string | null; notice: unknown }> {
  let _csrf = await browser.csrfToken(SETTINGS_PATH)
  let response = await browser.post(routes.settings.calendar.check.href(), { _csrf })
  return (await response.json()) as { name: string | null; notice: unknown }
}

describe('Settings › Kalendář spolku (16h–16j)', () => {
  beforeEach(async () => {
    testApp = await startTestApp('calendar')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('picks the only calendar, drawn as a text, and then offers to change it', async () => {
    let marie = await administrator()
    let before = await section(marie)
    assert.match(before, /Zatím žádný\. Bez něj nejde potvrdit termín schůzky\./)
    assert.match(before, />Vybrat<span class="vdm-sr-only"> kalendář spolku<\/span>/)
    assert.doesNotMatch(before, /role="status"/)

    let dialog = await dialogOf(marie.get(DIALOG_PATH))
    assert.match(dialog, /Vybrat kalendář spolku/)
    assert.match(dialog, /Schůzky výboru, redakce a celého spolku/)
    assert.doesNotMatch(dialog, /type="radio"/)
    assert.doesNotMatch(dialog, new RegExp(`>${FAKE_CALENDAR_ID}<`))

    let saved = await pick(marie, FAKE_CALENDAR_ID)
    assert.equal(saved.status, 303)
    assert.equal(saved.headers.get('Location'), BACK)
    assert.match(await textOf(marie.get(SETTINGS_PATH)), /Kalendář spolku je uložený\./)
    let after = await section(marie)
    assert.match(after, />Schůzky spolku</)
    assert.match(after, />Změnit<span class="vdm-sr-only"> kalendář spolku<\/span>/)
    assert.match(after, /role="status"/)
  })

  it('offers several with nothing picked, and changes to one without Meet after a warning', async () => {
    let marie = await administrator()
    testApp.sharedCalendars.change(EVENTS_ID, { sharing: 'write' })
    testApp.sharedCalendars.change(TRIAL_ID, { sharing: 'read' })
    let dialog = await dialogOf(marie.get(DIALOG_PATH))
    assert.equal(dialog.split('type="radio"').length - 1, 2)
    assert.doesNotMatch(dialog, / checked|Zkušební/)
    assert.match(dialog, /Bez Google Meet\. Termín schůzky s odkazem na Meet nepůjde potvrdit\./)

    let missing = await pick(marie)
    assert.equal(missing.status, 400)
    assert.match(await dialogOf(missing), /Vyberte kalendář\./)

    await pick(marie, FAKE_CALENDAR_ID)
    dialog = await dialogOf(marie.get(DIALOG_PATH))
    assert.match(dialog, /Dosavadní kalendář: <span[^>]*>Schůzky spolku</)
    assert.match(dialog, /Dřív potvrzené schůzky zůstanou v dosavadním kalendáři\./)
    assert.doesNotMatch(dialog, /type="radio"/)

    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { sharing: 'read' })
    dialog = await dialogOf(marie.get(DIALOG_PATH))
    assert.match(dialog, /nemůže je ani měnit nebo rušit\./)
    await pick(marie, EVENTS_ID)
    assert.match(await section(marie), />Akce spolku</)
  })

  it('picks the own calendar of the app’s mailbox', async () => {
    let marie = await administrator()
    await pick(marie, FAKE_CALENDAR_ID)
    testApp.sharedCalendars.change(MAILBOX_ID, { sharing: 'write' })
    assert.match(await dialogOf(marie.get(DIALOG_PATH)), /Schůzky Vedneměsíčník/)
    assert.equal((await pick(marie, MAILBOX_ID)).status, 303)
    assert.match(await section(marie), />Schůzky Vedneměsíčník</)
  })

  it('says how a calendar gets shared while there is none, or no other', async () => {
    let marie = await administrator()
    await pick(marie, FAKE_CALENDAR_ID)
    assert.match(await dialogOf(marie.get(DIALOG_PATH)), /Žádný další kalendář/)

    testApp.sharedCalendars.unshareAll()
    let dialog = await dialogOf(marie.get(DIALOG_PATH))
    assert.match(dialog, /že tento účet přijal sdílení přes odkaz v e-mailu od Googlu\./)
    assert.match(dialog, /Načíst znovu/)
    assert.doesNotMatch(dialog, /type="submit"/)
  })

  it('refuses a calendar the app lost the right to write into while the dialog was open', async () => {
    let marie = await administrator()
    await marie.get(DIALOG_PATH)
    for (let sharing of ['read', 'not-shared'] as const) {
      testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { sharing: 'write' })
      await marie.get(DIALOG_PATH)
      testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { sharing })
      let refused = await pick(marie, FAKE_CALENDAR_ID)
      assert.equal(refused.status, 400)
      let dialog = await dialogOf(refused)
      assert.match(dialog, /Do kalendáře „Schůzky spolku“ už aplikace nesmí zapisovat\./)
      assert.match(dialog, /Zatím tu žádný není\./)
      assert.doesNotMatch(dialog, /Vyberte jiný kalendář/)
    }
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { sharing: 'write' })
    testApp.sharedCalendars.change(TRIAL_ID, { sharing: 'write' })
    await marie.get(DIALOG_PATH)
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { sharing: 'read' })
    assert.match(
      await dialogOf(await pick(marie, FAKE_CALENDAR_ID)),
      /Vyberte jiný kalendář\. Do kalendáře „Schůzky spolku“/,
    )
    assert.match(await section(marie), /Zatím žádný\./)
  })

  it('saves no calendar Google never listed', async () => {
    let marie = await administrator()
    let refused = await pick(marie, 'eva.mala@vednemesicnik.test')
    assert.equal(refused.status, 400)
    let html = await textOf(refused)
    assert.doesNotMatch(html, /eva\.mala@/)
    assert.match(html, /Vyberte kalendář\./)
    assert.match(await section(marie), /Zatím žádný\./)
  })

  it('tells two calendars of one name apart by their ids, the picked one included', async () => {
    let marie = await administrator()
    await pick(marie, FAKE_CALENDAR_ID)
    testApp.sharedCalendars.change(SAME_NAME_ID, { sharing: 'write' })
    let dialog = await dialogOf(marie.get(DIALOG_PATH))
    for (let id of [FAKE_CALENDAR_ID, SAME_NAME_ID]) {
      assert.ok(dialog.includes(`>${id}</span>`), id)
    }
  })

  it('keeps the choice in the dialog when Google does not answer the save', async () => {
    let marie = await administrator()
    testApp.sharedCalendars.setMode('unavailable')
    let silent = await dialogOf(marie.get(DIALOG_PATH))
    assert.match(silent, /Zkuste kalendáře načíst za chvíli znovu\. Google teď neodpovídá\./)
    assert.match(silent, /Načíst znovu/)

    testApp.sharedCalendars.setMode('answers')
    testApp.sharedCalendars.change(TRIAL_ID, { sharing: 'write' })
    await marie.get(DIALOG_PATH)
    testApp.sharedCalendars.setMode('unavailable')
    let refused = await pick(marie, TRIAL_ID)
    assert.equal(refused.status, 400)
    let dialog = await dialogOf(refused)
    assert.match(dialog, /Zkuste kalendář uložit za chvíli znovu\./)
    let chosen = dialog.split('<input').find((input) => input.includes(' checked'))
    assert.match(chosen ?? '', /value="zkusebni@/)
    assert.match(await section(marie), /Zatím žádný\./)
  })

  it('leads to the account while it is not connected', async () => {
    let marie = await administrator({ isConnected: false })
    let html = await section(marie)
    assert.match(html, /Vybrat ho půjde, až bude připojený účet schuzky\.app@\./)
    assert.doesNotMatch(html, /href=/)
    assert.equal((await marie.get(DIALOG_PATH)).headers.get('Location'), ACCOUNTS)
    assert.equal((await pick(marie, FAKE_CALENDAR_ID)).headers.get('Location'), ACCOUNTS)
  })

  it('finds out that Google no longer accepts the account by asking', async () => {
    let marie = await administrator()
    await pick(marie, FAKE_CALENDAR_ID)
    testApp.sharedCalendars.setMode('unavailable')
    testApp.sharedCalendars.beforeAnswer(async () => {
      testApp.consent.revokeTokens()
      await testApp.app.refreshAccount()
    })
    assert.equal((await marie.get(DIALOG_PATH)).headers.get('Location'), ACCOUNTS)
    let html = await section(marie)
    assert.match(html, />Schůzky spolku</)
    assert.doesNotMatch(html, /Změnit|role="status"/)
  })

  it('tells the page what stopped working, and keeps the new name', async () => {
    let marie = await administrator()
    assert.deepEqual(await check(marie), { name: null, notice: null })
    await pick(marie, FAKE_CALENDAR_ID)

    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { name: 'Schůzky' })
    assert.deepEqual(await check(marie), { name: 'Schůzky', notice: null })
    assert.match(await section(marie), />Schůzky</)

    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { hasMeet: false })
    assert.match(JSON.stringify(await check(marie)), /"tone":"warning"/)
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { sharing: 'not-shared' })
    assert.match(JSON.stringify(await check(marie)), /„Schůzky“.*"tone":"error"/)
    testApp.sharedCalendars.setMode('unavailable')
    assert.deepEqual(await check(marie), { name: null, notice: null })
  })

  it('lets nobody but an administrator see or pick a calendar', async () => {
    let marie = await administrator()
    let eva = testApp.browser()
    await eva.signIn(EVA)
    let _csrf = await eva.csrfToken(routes.home.href())
    let home = routes.home.href()
    assert.equal((await eva.get(DIALOG_PATH)).headers.get('Location'), home)
    for (let path of [DIALOG_PATH, routes.settings.calendar.check.href()]) {
      let response = await eva.post(path, { _csrf, calendar: FAKE_CALENDAR_ID })
      assert.equal(response.headers.get('Location'), home)
    }
    assert.match(await section(marie), /Zatím žádný\./)
  })

  it('saves nothing for an administrator who lost the role while Google was asked', async () => {
    let marie = await administrator()
    await marie.post(routes.settings.addAccess.href(), {
      _csrf: await marie.csrfToken(SETTINGS_PATH),
      email: EVA.email,
      kind: 'account',
    })
    let eva = testApp.browser()
    await eva.signIn(EVA)
    let _csrf = await eva.csrfToken(SETTINGS_PATH)
    let removal = /\/settings\/admins\/[a-z0-9]+\/remove/.exec(
      await textOf(marie.get(SETTINGS_PATH)),
    )
    testApp.sharedCalendars.beforeAnswer(async () => {
      await marie.post(removal?.[0] ?? '', { _csrf: await marie.csrfToken(SETTINGS_PATH) })
    })
    let response = await eva.post(DIALOG_PATH, { _csrf, calendar: FAKE_CALENDAR_ID })
    assert.equal(response.headers.get('Location'), routes.home.href())
    assert.match(await section(marie), /Zatím žádný\./)
  })
})
