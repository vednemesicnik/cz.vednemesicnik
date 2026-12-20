import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { now, stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, MARIE, textOf } from '../../test-app.server.ts'
import {
  type Browser,
  confirmDate,
  create,
  GUEST,
  guestBrowser,
  guestLinkPath,
  inDays,
  KAREL,
  keyOf,
  organiser,
  plain,
  setDeadline,
  signedIn,
  slotIdsOf,
  startMeetings,
  testApp,
  write,
} from './meeting-steps.server.ts'
import { meetingWithLink } from './open-link-steps.server.ts'
import { ACCOUNT_PROMPT_TEXT } from './public/account-prompt-text.ts'

const NUDGE = plain(ACCOUNT_PROMPT_TEXT.nudge)
const WAITS = `Žádost s kontaktním e-mailem ${GUEST} čeká na vyřízení od 23. 11. 2026.`

/** What a page says, without the markup. */
async function read(page: Promise<Response>): Promise<string> {
  return (await textOf(page)).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
}

function readPage(browser: Browser, key: string): Promise<string> {
  return read(browser.get(routes.meetings.show.href({ key })))
}

async function meetingWithGuest() {
  let jakub = await organiser()
  let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
  return { guest: await guestBrowser(key), jakub, key }
}

/** Cancels the meeting now, as its organiser would. */
function cancelled(key: string): Promise<void> {
  return write(
    sql`UPDATE meetings SET state = 'cancelled', cancelled_at = ${stamp(now())} WHERE key = ${key}`,
  )
}

async function dismiss(browser: Browser, key: string): Promise<Response> {
  let token = await browser.csrfToken(routes.meetings.show.href({ key }))
  return browser.post(routes.meetings.dismissAccountPrompt.href({ key }), { _csrf: token })
}

describe('the nudge to ask for an account', () => {
  beforeEach(() => startMeetings('account-prompt'))
  afterEach(() => testApp.close())

  it('points a guest to Žádosti with nothing about them in the address', async () => {
    let { guest, key } = await meetingWithGuest()
    let html = await textOf(guest.get(routes.meetings.show.href({ key })))

    assert.ok((await readPage(guest, key)).includes(NUDGE))
    let link = /<a[^>]*href="(http:\/\/localhost:44200[^"]*)"[^>]*>/.exec(html)
    assert.equal(link?.[1], 'http://localhost:44200/form/account?from=schuzky')
    assert.match(link?.[0] ?? '', /rel="noopener"/)
    assert.match(link?.[0] ?? '', /target="_blank"/)
    assert.deepEqual(testApp.zadosti.asked, [GUEST, GUEST])
  })

  it('says since when a request waits, in place of the nudge', async () => {
    let { guest, key } = await meetingWithGuest()
    testApp.zadosti.setMode('pending', '2026-11-23')
    let page = await readPage(guest, key)

    assert.ok(page.includes(WAITS))
    assert.ok(!page.includes(NUDGE))
    assert.ok(!page.includes(plain(ACCOUNT_PROMPT_TEXT.dismiss)))
  })

  it('draws the nudge when Žádosti does not answer', async () => {
    let { guest, key } = await meetingWithGuest()
    testApp.zadosti.setMode('silent')
    assert.ok((await readPage(guest, key)).includes(NUDGE))
    assert.ok((await readPage(guest, key)).includes(NUDGE))
    assert.equal(testApp.zadosti.asked.length, 1)
  })

  it('stands while the date is picked and once it is confirmed', async () => {
    let { guest, jakub, key } = await meetingWithGuest()
    let [slot = ''] = await slotIdsOf(guest, key)
    await setDeadline(key, inDays(-1))
    let waiting = await readPage(guest, key)
    assert.ok(waiting.includes('Termín vybírá organizátor.'))
    assert.ok(waiting.includes(NUDGE))

    assert.equal((await confirmDate(jakub, key, slot)).status, 303)
    let confirmed = await readPage(guest, key)
    assert.ok(confirmed.includes('Potvrzeno'))
    assert.ok(confirmed.includes(NUDGE))
  })

  it('leaves a cancelled meeting without it, and Žádosti unasked', async () => {
    let { guest, key } = await meetingWithGuest()
    await cancelled(key)
    let page = await readPage(guest, key)

    assert.ok(page.includes('Zrušeno'))
    assert.ok(!page.includes(NUDGE))
    assert.deepEqual(testApp.zadosti.asked, [])
  })

  it('never asks about a member, the organiser or somebody on the open link', async () => {
    testApp.zadosti.setMode('pending')
    let { jakub, key, path } = await meetingWithLink()
    let eva = await signedIn()
    await eva.get(path)
    for (let page of [
      await readPage(jakub, key),
      await readPage(eva, key),
      await read(testApp.browser().get(path)),
    ]) {
      assert.ok(page.includes('Redakční rada · prosinec'))
      assert.ok(!page.includes(NUDGE))
      assert.ok(!page.includes('čeká na vyřízení'))
    }
    assert.deepEqual(testApp.zadosti.asked, [])
  })

  it('never tells somebody signed in to ask for one, on a personal link either', async () => {
    let { key } = await meetingWithGuest()
    let marie = await signedIn(MARIE)
    assert.equal((await marie.get(guestLinkPath(key))).status, 303)
    let page = await readPage(marie, key)

    assert.ok(page.includes(GUEST))
    assert.ok(!page.includes(NUDGE))
    assert.deepEqual(testApp.zadosti.asked, [])
  })
})

describe('putting the nudge away', () => {
  beforeEach(() => startMeetings('account-prompt-away'))
  afterEach(() => testApp.close())

  it('takes it off this meeting for good, whether Žádosti answers or not', async () => {
    let { guest, key } = await meetingWithGuest()
    assert.equal((await dismiss(guest, key)).status, 204)

    assert.ok(!(await readPage(guest, key)).includes(NUDGE))
    testApp.zadosti.setMode('silent')
    assert.ok(!(await readPage(guest, key)).includes(NUDGE))
  })

  it('leaves the state of a request that waits', async () => {
    let { guest, key } = await meetingWithGuest()
    await dismiss(guest, key)
    testApp.zadosti.setMode('pending', '2026-11-23')
    assert.ok((await readPage(guest, key)).includes(WAITS))
  })

  it('takes a repeat, and one from a page older than the cancellation', async () => {
    let { guest, key } = await meetingWithGuest()
    let token = await guest.csrfToken(routes.meetings.show.href({ key }))
    let action = routes.meetings.dismissAccountPrompt.href({ key })
    assert.equal((await guest.post(action, { _csrf: token })).status, 204)
    assert.equal((await guest.post(action, { _csrf: token })).status, 204)
    await cancelled(key)
    assert.equal((await guest.post(action, { _csrf: token })).status, 204)
  })

  it('shows it again at the next meeting', async () => {
    let { guest, jakub, key } = await meetingWithGuest()
    await dismiss(guest, key)
    let next = keyOf(await create(jakub, { title: 'Valná hromada' }))
    assert.ok((await readPage(await guestBrowser(next), next)).includes(NUDGE))
  })

  it('takes nothing without the token, nor from anybody but this meeting’s guest', async () => {
    let { guest, jakub, key } = await meetingWithGuest()
    let action = routes.meetings.dismissAccountPrompt.href({ key })
    assert.equal((await guest.post(action, {})).status, 401)

    let next = keyOf(await create(jakub, { title: 'Valná hromada' }))
    let stranger = await guestBrowser(next)
    let token = await stranger.csrfToken(routes.meetings.show.href({ key: next }))
    assert.equal((await stranger.post(action, { _csrf: token })).status, 403)
    assert.equal((await dismiss(testApp.browser(), key)).status, 403)
    let eva = await signedIn()
    let evasToken = await eva.csrfToken(routes.meetings.show.href({ key }))
    assert.equal((await eva.post(action, { _csrf: evasToken })).status, 403)

    assert.ok((await readPage(guest, key)).includes(NUDGE))
  })
})
