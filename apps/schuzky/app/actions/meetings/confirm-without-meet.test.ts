import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { FAKE_CALENDAR_ID } from '../../calendar/fake-calendar.server.ts'
import { now, stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, MARIE, textOf } from '../../test-app.server.ts'
import { SLOT_FIELD } from './change-date-dialog.tsx'
import { MEET_FIELD } from './confirm-dialog.tsx'
import { CONFIRM_MESSAGES, CONFIRM_TEXT, NO_CALENDAR_TEXT } from './confirm-text.ts'
import {
  assertSays,
  confirmDate,
  create,
  drawnFields,
  eventRowOf,
  inDays,
  keyOf,
  organiser,
  plain,
  setEvent,
  signedIn,
  slotIdsOf,
  startMeetings,
  stateOf,
  testApp,
} from './meeting-steps.server.ts'

const EVENTS_ID = 'akce-spolku@group.calendar.vednemesicnik.test'
const MAILBOX_ID = 'schuzky@vednemesicnik.test'

/** The Meet box, locked and not checked. */
const meetLocked = new RegExp(
  `<input(?=[^>]*name="${MEET_FIELD}")(?=[^>]* disabled[ =/>])(?![^>]* checked[ =/>])[^>]*>`,
)

function assertSilent(html: string, sentence: string): void {
  assert.ok(!plain(html).includes(plain(sentence)), sentence)
}

/** Has an administrator connect the app's account and pick the calendar `id` in Settings. */
async function pick(id: string): Promise<void> {
  let marie = await signedIn(MARIE)
  let settings = routes.settings.index.href()
  let connect = { _csrf: await marie.csrfToken(settings) }
  let toGoogle = await marie.post(routes.settings.account.connect.href(), connect)
  await marie.get(toGoogle.headers.get('Location') ?? '')
  let choice = { _csrf: await marie.csrfToken(settings), calendar: id }
  let saved = await marie.post(routes.settings.calendar.save.href(), choice)
  assert.equal(saved.headers.get('Location'), `${settings}#calendar`)
}

describe('Confirming into a calendar without Meet, or with none picked (14ae, 14af)', () => {
  let jakub: Awaited<ReturnType<typeof organiser>>

  beforeEach(async () => {
    await startMeetings('without-meet')
    jakub = await organiser()
  })

  afterEach(async () => {
    await testApp.close()
  })

  /** A voting meeting and the address of the dialog for its first date. */
  async function voting(fields: Record<string, string | string[]> = {}) {
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email], ...fields }))
    let [first] = await slotIdsOf(jakub, key)
    return {
      ask: routes.meetings.askConfirm.href({ key, slot: String(first) }),
      first: first!,
      key,
    }
  }

  /** Sends the drawn dialog as it is. */
  function sendDrawn(html: string, key: string, slot: string): Promise<Response> {
    let action = routes.meetings.confirm.href({ key, slot: String(slot) })
    return jakub.post(action, drawnFields(html, action))
  }

  /** Has Settings ask Google about the picked calendar, as its page does once it stands. */
  async function checkSettings(): Promise<void> {
    let marie = await signedIn(MARIE)
    let _csrf = await marie.csrfToken(routes.settings.index.href())
    assert.equal((await marie.post(routes.settings.calendar.check.href(), { _csrf })).status, 200)
  }

  it('locks the box, and has whoever wanted the link confirm without it', async () => {
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { hasMeet: false })
    let { ask, first, key } = await voting({ [MEET_FIELD]: 'on' })
    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, meetLocked)
    assertSays(dialog, CONFIRM_TEXT.meetNotAllowed)
    assertSays(dialog, CONFIRM_TEXT.meetWanted)
    assertSays(dialog, CONFIRM_TEXT.actionWithoutMeet)
    /* The runtime would keep a live box checked; a new document does not. */
    assert.match(dialog, /<form(?=[^>]*\/confirm\/)(?=[^>]*data-rmx-document)/)

    assert.equal((await sendDrawn(dialog, key, first)).status, 303)
    assert.equal(await stateOf(key), 'confirmed')
    assert.equal(testApp.calendar.events[0]?.asked.hasMeet, false)
  })

  it('says only under the box why there is no link when nobody asked for it', async () => {
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { hasMeet: false })
    let { ask } = await voting()
    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, meetLocked)
    assertSays(dialog, CONFIRM_TEXT.meetNotAllowed)
    assertSilent(dialog, CONFIRM_TEXT.meetWanted)
    assertSays(dialog, CONFIRM_TEXT.action)
  })

  it('learns from Google’s refusal, says it once as an error and knows it next time', async () => {
    let { ask, first, key } = await voting()
    await pick(FAKE_CALENDAR_ID)
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { hasMeet: false })
    assert.doesNotMatch(await textOf(jakub.get(ask)), meetLocked)

    let refused = await confirmDate(jakub, key, first)
    assert.equal(refused.status, 400)
    let dialog = await textOf(refused)
    assertSays(dialog, CONFIRM_MESSAGES.noMeet)
    assertSilent(dialog, CONFIRM_TEXT.meetWanted)
    assert.match(dialog, meetLocked)
    assertSays(dialog, CONFIRM_TEXT.actionWithoutMeet)
    assert.equal(await eventRowOf(key), undefined)

    assert.match(await textOf(jakub.get(ask)), meetLocked)
    assert.equal((await confirmDate(jakub, key, first, false)).status, 303)
    assert.equal(await stateOf(key), 'confirmed')
  })

  it('keeps the button of who wanted the link after another refusal, also when only the dialog asked for it', async () => {
    let { first, key } = await voting()
    await pick(FAKE_CALENDAR_ID)
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { hasMeet: false })
    let dialog = await textOf(confirmDate(jakub, key, first))
    assertSays(dialog, CONFIRM_MESSAGES.noMeet)

    testApp.calendar.setMode('refuses')
    for (let attempt = 0; attempt < 2; attempt += 1) {
      dialog = await textOf(sendDrawn(dialog, key, first))
      assertSays(dialog, CONFIRM_MESSAGES.refused)
      assertSilent(dialog, CONFIRM_TEXT.meetWanted)
      assert.match(dialog, meetLocked)
      assertSays(dialog, CONFIRM_TEXT.actionWithoutMeet)
    }
  })

  it('says that an earlier attempt is still unknown when only its second sending was refused', async () => {
    let { first, key } = await voting({ [MEET_FIELD]: 'on' })
    await pick(FAKE_CALENDAR_ID)
    testApp.calendar.setMode('drops')
    await confirmDate(jakub, key, first)
    testApp.calendar.setMode('answers')
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { hasMeet: false })

    await setEvent(key, { attempted_at: stamp(now().subtract({ minutes: 2 })) })
    let dialog = await textOf(confirmDate(jakub, key, first))
    assertSays(dialog, CONFIRM_MESSAGES.lost)
    assertSilent(dialog, CONFIRM_MESSAGES.noMeet)
    assert.match(dialog, meetLocked)
    assertSays(dialog, CONFIRM_TEXT.actionWithoutMeet)

    await setEvent(key, { attempted_at: '2026-01-01T00:00:00.000Z' })
    assert.equal((await sendDrawn(dialog, key, first)).status, 303)
    assert.equal(testApp.calendar.events.length, 1)
    assert.equal(testApp.calendar.events[0]?.asked.hasMeet, false)
  })

  it('offers the link again once Settings has seen that the calendar allows Meet', async () => {
    let { ask } = await voting({ [MEET_FIELD]: 'on' })
    await pick(FAKE_CALENDAR_ID)
    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { hasMeet: false })
    await checkSettings()
    assert.match(await textOf(jakub.get(ask)), meetLocked)

    testApp.sharedCalendars.change(FAKE_CALENDAR_ID, { hasMeet: true })
    assert.match(await textOf(jakub.get(ask)), meetLocked)
    await checkSettings()
    let dialog = await textOf(jakub.get(ask))
    assert.doesNotMatch(dialog, meetLocked)
    assertSays(dialog, CONFIRM_TEXT.action)
  })

  it('confirms nothing until a calendar is picked', async () => {
    let { ask, first, key } = await voting()
    /* Opened while a calendar was there. */
    let csrf = await jakub.csrfToken(ask)
    testApp.sharedCalendars.setNeedsPick(true)
    let dialog = await textOf(jakub.get(ask))
    assertSays(dialog, NO_CALENDAR_TEXT.title)
    assertSays(dialog, NO_CALENDAR_TEXT.reason)
    assert.ok(!dialog.includes(`name="${MEET_FIELD}"`))

    let post = routes.meetings.confirm.href({ key, slot: String(first) })
    let sent = await jakub.post(post, { _csrf: csrf })
    assert.equal(sent.status, 400)
    assertSays(await textOf(sent), NO_CALENDAR_TEXT.title)
    assert.equal(testApp.calendar.events.length, 0)

    await pick(FAKE_CALENDAR_ID)
    assert.equal((await confirmDate(jakub, key, first)).status, 303)
  })

  it('names the calendar the event is in after another is picked, and cancels it there', async () => {
    let { first, key } = await voting()
    await pick(FAKE_CALENDAR_ID)
    await confirmDate(jakub, key, first)
    testApp.sharedCalendars.change(EVENTS_ID, { sharing: 'write' })
    await pick(EVENTS_ID)

    for (let href of [
      routes.meetings.askCancel.href({ key }),
      routes.meetings.askChangeDate.href({ key }),
      routes.meetings.editDetails.href({ key }),
    ]) {
      let page = await textOf(jakub.get(href))
      assert.match(page, />Schůzky spolku<\/strong>/, href)
      assert.ok(!page.includes('Akce spolku'), href)
    }
    let csrf = await jakub.csrfToken(routes.meetings.askCancel.href({ key }))
    await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
    assert.equal(await stateOf(key), 'cancelled')

    let other = await voting()
    assert.match(await textOf(jakub.get(other.ask)), />Akce spolku<\/strong>/)
    await confirmDate(jakub, other.key, other.first, false)
    assert.equal(testApp.calendar.events.at(-1)?.stored.calendarId, EVENTS_ID)
  })

  it('moves and cancels an earlier event in its calendar once the mailbox’s own is picked', async () => {
    let { first, key } = await voting()
    let [, second] = await slotIdsOf(jakub, key)
    await pick(FAKE_CALENDAR_ID)
    await confirmDate(jakub, key, first)
    testApp.sharedCalendars.change(MAILBOX_ID, { sharing: 'write' })
    await pick(MAILBOX_ID)

    let action = routes.meetings.changeDate.href({ key })
    let drawn = drawnFields(
      await textOf(jakub.get(routes.meetings.askChangeDate.href({ key }))),
      action,
    )
    let moved = await jakub.post(action, { ...drawn, [SLOT_FIELD]: String(second) })
    assert.equal(moved.status, 303)
    let [event] = testApp.calendar.events
    assert.equal(event?.stored.calendarId, FAKE_CALENDAR_ID)
    assert.equal(event?.stored.start.toString(), `${inDays(14)}T18:00:00`)

    let csrf = await jakub.csrfToken(routes.meetings.askCancel.href({ key }))
    await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
    assert.equal(await stateOf(key), 'cancelled')
    assert.equal(testApp.calendar.events[0]?.isDeleted, true)

    let later = await voting()
    assert.equal((await confirmDate(jakub, later.key, later.first)).status, 303)
    assert.equal(testApp.calendar.events.at(-1)?.stored.calendarId, MAILBOX_ID)
  })

  it('names and finds an attempt whose answer was lost in the calendar it went to', async () => {
    let { ask, first, key } = await voting()
    await pick(FAKE_CALENDAR_ID)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first)
    testApp.calendar.setMode('answers')
    testApp.sharedCalendars.change(EVENTS_ID, { sharing: 'write' })
    await pick(EVENTS_ID)

    /* The picked one has no Meet, which says nothing of the one named. */
    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, />Schůzky spolku<\/strong>/)
    assert.doesNotMatch(dialog, meetLocked)
    assertSilent(dialog, CONFIRM_TEXT.meetNotAllowed)
    await setEvent(key, { attempted_at: '2026-01-01T00:00:00.000Z' })
    assert.equal((await confirmDate(jakub, key, first)).status, 303)
    assert.equal(testApp.calendar.events.length, 1)
    assert.equal((await eventRowOf(key))?.calendar_id, FAKE_CALENDAR_ID)
  })
})
