import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { PAGE_REQUEST, readErrorPage } from '@vednemesicnik/server-kit/fixtures/error-page.ts'
import { after, before, describe, it } from 'remix/test'

import {
  create,
  GUEST,
  guestBrowser,
  inDays,
  keyOf,
  organiser,
  startMeetings,
  testApp,
} from './actions/meetings/meeting-steps.server.ts'
import { errorWay } from './error-way.ts'
import { routes } from './routes.ts'

const OVERVIEW = { href: '/', label: 'Na přehled schůzek' }

let key: string

describe('the error pages of Schůzky', () => {
  before(async () => {
    await startMeetings('error-pages')
    let jakub = await organiser()
    key = keyOf(
      await create(jakub, {
        group: [],
        invitee: [GUEST],
        slot_day: [inDays(7)],
        slot_time: ['18:00'],
        title: 'Schůze výboru',
      }),
    )
  })
  after(() => testApp.close())

  it('tells a guest what to do at an address the app does not know', async () => {
    for (let path of ['/nothing-here', routes.meetings.show.href({ key: 'NoSuchMeeting' })]) {
      let page = await readErrorPage(testApp.browser().get(path, PAGE_REQUEST))
      assert.equal(page.status, 404, path)
      assert.equal(page.title, 'Stránka nenalezena · Schůzky', path)
      assert.deepEqual(page.links, [OVERVIEW], path)
      assert.match(page.text, /Nemáte účet na doméně spolku\?/, path)
    }
  })

  it('leads a guest who may not open a page of the meeting back to it', async () => {
    let guest = await guestBrowser(key)
    let page = await readErrorPage(guest.get(routes.meetings.edit.href({ key }), PAGE_REQUEST))
    assert.equal(page.status, 403)
    assert.equal(page.title, 'Sem nemáte přístup · Schůzky')
    assert.deepEqual(page.links, [
      { href: routes.meetings.show.href({ key }), label: 'Na schůzku' },
    ])
    assert.doesNotMatch(page.text, /Schůze výboru/)
  })

  it('leads a guest whose form was not found to the meeting, not to the sign-in', () => {
    let url = new URL(routes.meetings.vote.href({ key }), 'http://localhost')
    let { link } = errorWay({ isWrite: true, status: 404, url })
    assert.deepEqual(link, { href: routes.meetings.show.href({ key }), label: 'Na schůzku' })
  })

  it('sends a vote as a whole page, so the step back from an error finds it filled in', async () => {
    let guest = await guestBrowser(key)
    let html = await (await guest.get(routes.meetings.show.href({ key }))).text()
    assert.match(html, /<form(?=[^>]*\/vote")(?=[^>]*data-rmx-document)/)
  })

  it('leaves a script and another app the bare answer', async () => {
    let browser = testApp.browser()
    for (let path of ['/nothing-here', routes.meetings.show.href({ key: 'NoSuchMeeting' })]) {
      let response = await browser.get(path, { Accept: '*/*' })
      assert.equal(response.status, 404, path)
      assert.match(response.headers.get('Content-Type') ?? '', /^text\/plain/, path)
    }
  })

  it('leads from an error in a meeting to the meeting, and says the error happened', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let guest = await guestBrowser(key)
    await testApp.app.close()

    let page = await readErrorPage(guest.get(routes.meetings.editVote.href({ key }), PAGE_REQUEST))
    assert.equal(page.status, 500)
    assert.equal(page.title, 'Stránku se nepodařilo načíst · Schůzky')
    assert.deepEqual(page.links, [
      { href: '', label: 'Zkusit znovu' },
      { href: routes.meetings.show.href({ key }), label: 'Na schůzku' },
    ])
    assert.deepEqual(
      testApp.errors.map(({ area }) => area),
      ['request'],
    )
  })
})
