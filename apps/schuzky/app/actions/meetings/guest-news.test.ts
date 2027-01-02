import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import type { Notice } from '../../mail/send-notice.server.ts'
import { routes } from '../../routes.ts'
import { EVA, textOf } from '../../test-app.server.ts'

import { CONFIRM_MESSAGES } from './confirm-text.ts'
import { guestsSentText } from './guest-news-text.ts'
import {
  assertSays,
  type Browser,
  confirmDate,
  create,
  drawnFields,
  eventually,
  GUEST,
  guestBrowser,
  inDays,
  keyOf,
  leaveEmails,
  organiser,
  plain,
  signedIn,
  slotIdsOf,
  startMeetings,
  stateOf,
  testApp,
} from './meeting-steps.server.ts'
import { UNREACHED_ONCE, UNREACHED_TEXT } from './unreached-text.ts'

/* What the app itself writes about a confirmed meeting: to guests outside the domain alone. */

const SECOND_GUEST = 'petr.maly@external.test'

let jakub: Browser
let key: string
let show: string
let slots: string[]

/** A meeting with dates in 7 and 14 days at 18:00–19:30, voting. */
async function meeting(invitee = [EVA.email, GUEST], place = 'Klubovna'): Promise<void> {
  key = keyOf(await create(jakub, { group: [], invitee, place }))
  show = routes.meetings.show.href({ key })
  slots = await slotIdsOf(jakub, key)
}

/** The app's e-mails about the meeting but its invitations, the oldest first. */
function news(): Notice[] {
  return testApp.notices.outbox.filter(
    (notice) => notice.meeting.key === key && notice.kind !== 'invitation',
  )
}

let told = () => news().map(({ kind, to }) => `${kind} ${to}`)

let eventId = () => testApp.calendar.events.at(-1)!.asked.id

async function changePlace(place: string): Promise<void> {
  let form = routes.meetings.editDetails.href({ key })
  let save = routes.meetings.saveDetails.href({ key })
  let drawn = drawnFields(await textOf(jakub.get(form)), save)
  await jakub.post(save, { ...drawn, place })
}

async function cancel(): Promise<void> {
  let csrf = await jakub.csrfToken(routes.meetings.askCancel.href({ key }))
  await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
}

describe('E-mails to guests about a confirmed meeting', () => {
  beforeEach(async () => {
    await startMeetings('guest-news')
    jakub = await organiser()
    await meeting()
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('tells the guest alone that the date is confirmed, and the organiser how many', async () => {
    let dialog = await textOf(jakub.get(routes.meetings.askConfirm.href({ key, slot: slots[0]! })))
    assertSays(
      dialog.replaceAll(/<[^>]+>/g, ''),
      'Na pozvánku odpovídají v kalendáři. Hostovi pošlou e-mail i Schůzky.',
    )
    await confirmDate(jakub, key, slots[0]!)
    let [notice, ...others] = news()
    assert.deepEqual(others, [])
    assert.ok(notice?.kind === 'date-confirmed')
    assert.equal(notice.to, GUEST)
    assert.deepEqual(notice.now, {
      end: `${inDays(7)}T19:30`,
      hasMeet: true,
      place: 'Klubovna',
      start: `${inDays(7)}T18:00`,
    })
    let page = await textOf(jakub.get(show))
    assertSays(page, CONFIRM_MESSAGES.confirmed)
    assertSays(page, guestsSentText(1))

    /* The link in it opens the meeting beside the one from the invitation. */
    let guest = await guestBrowser(key)
    assertSays(await textOf(guest.get(show)), 'Pokud vám přišla pozvánka z Kalendáře Google')
  })

  it('writes to nobody on the domain, and says nothing of guests where there is none', async () => {
    await meeting([EVA.email])
    let dialog = await textOf(jakub.get(routes.meetings.askConfirm.href({ key, slot: slots[0]! })))
    assert.doesNotMatch(plain(dialog), /pošlou e-mail i Schůzky/)
    await confirmDate(jakub, key, slots[0]!)
    assert.doesNotMatch(plain(await textOf(jakub.get(show))), /Schůzky odeslaly/)
    await cancel()
    assert.deepEqual(news(), [])
  })

  it('tells of an event moved by hand once, whoever opens the meeting first', async () => {
    await confirmDate(jakub, key, slots[0]!)
    testApp.calendar.move(eventId(), { hours: 1 })
    let eva = await signedIn(EVA)
    await Promise.all([eva.get(show), jakub.get(show), eva.get(show)])
    await eventually(() => news().length === 2)
    await jakub.get(show)
    let changed = news()[1]
    assert.ok(changed?.kind === 'meeting-changed')
    assert.equal(changed.before.start, `${inDays(7)}T18:00`)
    assert.equal(changed.now.start, `${inDays(7)}T19:00`)
    assert.deepEqual(changed.change, { isDateNew: true, place: 'kept' })
    assert.equal(news().length, 2)
  })

  it('tells of a confirmation that lost its answer once a visit finishes it', async () => {
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, slots[0]!)
    assert.deepEqual(news(), [])
    testApp.calendar.setMode('answers')
    await jakub.get(show)
    await eventually(() => news().length === 1)
    assert.deepEqual(told(), [`date-confirmed ${GUEST}`])
  })

  it('tells that a date deleted in the calendar fell, then the next one', async () => {
    await confirmDate(jakub, key, slots[0]!)
    testApp.calendar.remove(eventId())
    await jakub.get(show)
    await eventually(() => news().length === 2)
    await confirmDate(jakub, key, slots[1]!)
    assert.deepEqual(told(), [
      `date-confirmed ${GUEST}`,
      `date-dropped ${GUEST}`,
      `date-confirmed ${GUEST}`,
    ])
  })

  it('tells everybody of a cancellation once, when the event was deleted before', async () => {
    await confirmDate(jakub, key, slots[0]!)
    testApp.calendar.remove(eventId())
    await jakub.get(show)
    await eventually(() => news().length === 2)
    await cancel()
    await jakub.get(show)
    assert.deepEqual(told().slice(2).toSorted(), [
      `cancellation ${EVA.email}`,
      `cancellation ${GUEST}`,
    ])
    for (let notice of news().slice(2)) {
      assert.ok(notice.kind === 'cancellation' && !notice.isToldByCalendar)
    }
  })

  it('says in a cancellation that Google may write too, when it deleted the event', async () => {
    await confirmDate(jakub, key, slots[0]!)
    await cancel()
    let last = news().at(-1)
    assert.ok(last?.kind === 'cancellation' && last.isToldByCalendar)
    assert.deepEqual(last.dates, [{ end: `${inDays(7)}T19:30`, start: `${inDays(7)}T18:00` }])
    assert.equal(news().length, 2)
  })

  it('leaves with none of the day’s e-mails left', async () => {
    await leaveEmails(key, 0)
    await confirmDate(jakub, key, slots[0]!)
    assert.deepEqual(told(), [`date-confirmed ${GUEST}`])
  })

  it('names whom an e-mail did not reach at every opening, until a newer one leaves', async () => {
    await meeting([GUEST, SECOND_GUEST])
    testApp.notices.setMode('fails')
    await confirmDate(jakub, key, slots[0]!)
    assert.equal(await stateOf(key), 'confirmed')
    for (let visit of [1, 2]) {
      let page = await textOf(jakub.get(show))
      assertSays(page, UNREACHED_TEXT['when-and-where'])
      assertSays(page, `${GUEST}, ${SECOND_GUEST}`)
      assert.ok(!page.includes(plain(UNREACHED_ONCE)), `visit ${visit}`)
      assert.doesNotMatch(plain(page), /Schůzky odeslaly/)
    }
    /* A failed e-mail is not repeated by itself. */
    testApp.notices.setMode('answers')
    await jakub.get(show)
    assert.deepEqual(news(), [])
    let guestPage = await textOf((await guestBrowser(key)).get(show))
    assert.ok(!guestPage.includes(SECOND_GUEST))

    await changePlace('Kavárna')
    assert.deepEqual(told().toSorted(), [
      `date-confirmed ${GUEST}`,
      `date-confirmed ${SECOND_GUEST}`,
    ])
    assert.ok(!(await textOf(jakub.get(show))).includes(SECOND_GUEST + ','))
    assert.doesNotMatch(plain(await textOf(jakub.get(show))), /Dejte těmto lidem vědět/)
  })

  it('says in the callout what these people do not know', async () => {
    await confirmDate(jakub, key, slots[0]!, false)
    testApp.notices.setMode('fails')
    await changePlace('')
    assertSays(await textOf(jakub.get(show)), UNREACHED_TEXT['place-dropped'])

    testApp.calendar.remove(eventId())
    await jakub.get(show)
    await eventually(() => testApp.errors.length === 2)
    assertSays(await textOf(jakub.get(show)), UNREACHED_TEXT['date-dropped'])

    await cancel()
    let page = await textOf(jakub.get(show))
    assertSays(page, UNREACHED_TEXT.cancellation)
    assertSays(page, `${EVA.email}, ${GUEST}`)
    let reported = testApp.errors.map(({ error }) => String(error)).join(' ')
    assert.ok(!reported.includes(GUEST))
  })

  it('asks in the callout for the time alone where there is no place and no Meet', async () => {
    await meeting([GUEST], '')
    testApp.notices.setMode('fails')
    await confirmDate(jakub, key, slots[0]!, false)
    assertSays(await textOf(jakub.get(show)), UNREACHED_TEXT.when)
  })
})
