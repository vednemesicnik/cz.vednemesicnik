import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readSectionHeadings } from '@vednemesicnik/server-kit/fixtures/section-headings.ts'
import type { TestBrowser } from '@vednemesicnik/server-kit/fixtures/test-browser.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { after, beforeEach, describe, it } from 'remix/test'

import { FAKE_CALENDAR_ID } from '../../../calendar/fake-calendar.server.ts'
import { routes } from '../../../routes.ts'
import { EVA, JAKUB, MARIE, startTestApp, type TestApp, textOf } from '../../../test-app.server.ts'

/* _Změny Nastavení_ (`16k`) and its section in Settings (`16a`), through the whole app. */

const SETTINGS = routes.settings.index.href()
const CHANGES = routes.settings.changes.href()
const EVENTS_ID = 'akce-spolku@group.calendar.vednemesicnik.test'

let testApp: TestApp
let marie: TestBrowser

async function send(path: string, fields: Record<string, string> = {}): Promise<Response> {
  return marie.post(path, { _csrf: await marie.csrfToken(SETTINGS), ...fields })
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

async function connectAccount(): Promise<void> {
  let toGoogle = await send(routes.settings.account.connect.href())
  await marie.get(toGoogle.headers.get('Location') ?? '')
}

function pickCalendar(calendar: string): Promise<Response> {
  return send(routes.settings.calendar.save.href(), { calendar })
}

describe('the changes of Settings of Schůzky', () => {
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
    let before = readSectionHeadings(await textOf(marie.get(SETTINGS)))
    assert.ok(!before.includes('Změny Nastavení'))
    assert.match(await changesText(), /Zatím tu nejsou žádné záznamy\./)

    await send(routes.settings.addAccess.href(), { email: EVA.email, kind: 'account' })

    let settings = await textOf(marie.get(SETTINGS))
    assert.deepEqual(readSectionHeadings(settings), [...before, 'Změny Nastavení'])
    assert.ok(settings.includes(`href="${CHANGES}"`))
    assert.match(settings, /Poslední změna [\d. ]+, \d+:\d\d · Marie Horáková/)
  })

  it('say who became an administrator and which groups may create meetings', async () => {
    await send(routes.settings.addAccess.href(), { email: EVA.email, kind: 'account' })
    let [, remove = ''] =
      /href="(\/settings\/admins\/[^"]+\/remove)"/.exec(await textOf(marie.get(SETTINGS))) ?? []
    await send(remove)
    await send(routes.settings.addAccess.href(), {
      email: 'vybor@vednemesicnik.test',
      kind: 'group',
    })

    let page = await changesText()
    let sentences = [
      'Přidána skupina vybor@vednemesicnik.test',
      `Odebrán správce ${EVA.email}`,
      `Přidán správce ${EVA.email}`,
    ]
    let places = sentences.map((sentence) => page.indexOf(`${sentence} · Marie Horáková`))
    assert.ok(!places.includes(-1), page)
    assert.deepEqual(
      places.toSorted((one, other) => one - other),
      places,
    )
    assert.doesNotMatch(page, /Skupiny k pozvání|Kalendář spolku|Účty Schůzek/)
  })

  it('say which account was connected, which group may be invited and where the meetings go', async () => {
    await connectAccount()
    await send(routes.settings.invitableGroups.add.href(), {
      email: 'sefredakce@vednemesicnik.test',
    })
    assert.equal((await pickCalendar(FAKE_CALENDAR_ID)).status, 303)
    testApp.sharedCalendars.change(EVENTS_ID, { sharing: 'write' })
    assert.equal((await pickCalendar(EVENTS_ID)).status, 303)

    let page = await changesText()
    let parts = [
      'Skupiny k pozvání',
      'Přidána skupina k pozvání sefredakce@vednemesicnik.test · Marie Horáková',
      'Kalendář spolku',
      'Vybrán jiný kalendář spolku: Schůzky spolku → Akce spolku · Marie Horáková',
      'Vybrán kalendář spolku: Schůzky spolku · Marie Horáková',
      'Účty Schůzek',
      'Připojen účet schuzky.app@vednemesicnik.test · Marie Horáková',
    ]
    let places = parts.map((part) => page.indexOf(part))
    assert.ok(!places.includes(-1), page)
    assert.deepEqual(
      places.toSorted((one, other) => one - other),
      places,
    )
  })

  it('tell two calendars of one name apart by their IDs', async () => {
    await connectAccount()
    await pickCalendar(FAKE_CALENDAR_ID)
    testApp.sharedCalendars.change(EVENTS_ID, { name: 'Schůzky spolku', sharing: 'write' })
    await pickCalendar(EVENTS_ID)

    let page = await changesText()
    let [former, picked] = [FAKE_CALENDAR_ID, EVENTS_ID].map((id) => `Schůzky spolku, ${id}`)
    assert.ok(page.includes(`Vybrán jiný kalendář spolku: ${former} → ${picked} · Marie`), page)
    assert.ok(page.includes(`Vybrán kalendář spolku: ${former} · Marie`), page)
  })

  it('say under a calendar what Google called it later', async () => {
    await connectAccount()
    await pickCalendar(FAKE_CALENDAR_ID)
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { name: 'Porady' })
    await send(routes.settings.calendar.check.href())

    let page = await changesText()
    assert.ok(
      page.includes(
        'Vybrán kalendář spolku: Schůzky spolku · Marie HorákováKalendář byl v Googlu později přejmenován na „Porady“.',
      ),
      page,
    )
  })

  it('hold nothing of a change that was refused', async () => {
    let refused = await send(routes.settings.addAccess.href(), {
      email: MARIE.email,
      kind: 'account',
    })
    assert.equal(refused.status, 400)
    await send(routes.settings.addAccess.href(), { email: 'eva@external.test', kind: 'account' })
    assert.match(await changesText(), /Zatím tu nejsou žádné záznamy\./)
  })

  it('tell two people of one name apart by their addresses', async () => {
    await send(routes.settings.addAccess.href(), { email: EVA.email, kind: 'account' })
    await testApp.browser().signIn({ ...MARIE, email: 'horakova.marie@vednemesicnik.test' })

    let who = `Marie Horáková, ${MARIE.email}`
    assert.ok((await changesText()).includes(`Přidán správce ${EVA.email} · ${who}`))
  })

  it('are not there for somebody who does not administer', async () => {
    let jakub = testApp.browser()
    let anonymous = await jakub.get(CHANGES)
    assert.equal(anonymous.status, 303)
    assert.match(anonymous.headers.get('Location') ?? '', /^\/sign-in/)

    await jakub.signIn(JAKUB)
    let answer = await jakub.get(CHANGES)
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('Location'), routes.home.href())
  })
})
