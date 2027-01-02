import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { longDay, now, stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'

import {
  CANCEL_TEXT,
  cancelAttemptFailedText,
  cancelAttemptText,
  cancelledDateText,
  cancelUnknownText,
} from './cancel-text.ts'
import { guestsSentText } from './guest-news-text.ts'
import { CONFIRMED_TEXT } from './confirmed-text.ts'
import {
  assertSays,
  type Browser,
  confirmDate,
  create,
  endEvent,
  eventually,
  eventRowOf,
  GUEST,
  guestBrowser,
  inDays,
  KAREL,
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

let jakub: Browser
let key: string
let show: string
let ask: string

/** Confirms the meeting's first date, a week ahead at 18:00–19:30. */
async function confirmedMeeting(
  invitee: string[],
  fields: Record<string, string> = {},
): Promise<void> {
  key = keyOf(await create(jakub, { group: [], invitee, ...fields }))
  show = routes.meetings.show.href({ key })
  ask = routes.meetings.askCancel.href({ key })
  let [first] = await slotIdsOf(jakub, key)
  await confirmDate(jakub, key, first!)
  /* Takes the confirmation's toast away. */
  await jakub.get(show)
}

async function cancel(from = ask): Promise<Response> {
  let csrf = await jakub.csrfToken(from)
  return jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
}

function cancellationEmails(): number {
  return testApp.notices.outbox.filter(({ kind }) => kind === 'cancellation').length
}

/** Moves the sending of the delete `minutes` back. Returns when it was sent, as stored. */
async function sentAgo(minutes: number): Promise<Temporal.Instant> {
  let sentAt = now().subtract({ minutes })
  await setEvent(key, { delete_sent_at: stamp(sentAt) })
  return sentAt
}

/** Asserts that `html` is the dialog over the page, saying `error`. */
function assertDialogSays(html: string, error: string): void {
  let dialog = html.slice(html.indexOf('<dialog'))
  assertSays(dialog, CANCEL_TEXT.title)
  assertSays(dialog, error)
}

describe('Cancelling a confirmed meeting (14q–14v)', () => {
  beforeEach(async () => {
    await startMeetings('cancel-confirmed')
    jakub = await organiser()
    await confirmedMeeting([EVA.email, KAREL, GUEST])
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('asks with the date people lose, and says Google tells them (14q)', async () => {
    assert.ok((await textOf(jakub.get(show))).includes(`href="${ask}"`))
    let html = await textOf(jakub.get(ask))
    let dialog = html.slice(html.indexOf('<dialog')).replaceAll(/<[^>]+>/g, '')
    assertSays(dialog, `${longDay(Temporal.PlainDate.from(inDays(7)))}, 18:00–19:30`)
    assertSays(dialog, 'Událost se smaže z kalendáře Schůzky spolku. Kalendář Google pošle zrušení')
    assertSays(dialog, 'včetně 1 hosta. Hostovi pošlou e-mail i Schůzky.')
    assertSays(dialog, CANCEL_TEXT.final)
    assert.doesNotMatch(plain(dialog), /Aplikace pošle/)

    let eva = await signedIn(EVA)
    assert.ok(!(await textOf(eva.get(show))).includes(ask))
    assert.equal((await eva.get(ask)).status, 403)
  })

  it('deletes the event, writes to the guest alone and says who tells people (14t)', async () => {
    let sent = testApp.notices.outbox.length
    let answer = await cancel()
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('Location'), show)
    assert.equal(testApp.calendar.events[0]!.isDeleted, true)
    assert.equal(await stateOf(key), 'cancelled')
    assert.deepEqual(
      testApp.notices.outbox.slice(sent).map(({ kind, to }) => [kind, to]),
      [['cancellation', GUEST]],
    )

    let page = await textOf(jakub.get(show))
    assertSays(page, CANCEL_TEXT.done)
    assertSays(page, `${CANCEL_TEXT.byCalendar} ${guestsSentText(1)}`)
    let day = Temporal.PlainDate.from(inDays(7))
    for (let browser of [jakub, await signedIn(EVA), await guestBrowser(key)]) {
      let drawn = await textOf(browser.get(show))
      assertSays(drawn, CANCEL_TEXT.notHeld)
      assertSays(drawn, cancelledDateText(`${longDay(day)} ${day.year}, 18:00–19:30`))
      assert.ok(!drawn.includes(plain(CONFIRMED_TEXT.openCalendar)))
      assert.ok(!drawn.includes(ask))
    }
  })

  it('changes nothing after a delete that failed, and says so in the dialog (14r)', async () => {
    for (let [mode, message] of [
      ['refuses', CANCEL_TEXT.refused],
      ['unavailable', CANCEL_TEXT.unavailable],
    ] as const) {
      testApp.calendar.setMode(mode)
      let answer = await cancel()
      assert.equal(answer.status, 400)
      assertDialogSays(await textOf(answer), message)
      assert.equal(await stateOf(key), 'confirmed')
      assert.equal(testApp.calendar.events[0]!.isDeleted, false)
      assert.equal(cancellationEmails(), 0)
    }
    /* A failure the dialog has told leaves nothing on the page. */
    testApp.calendar.setMode('answers')
    assert.doesNotMatch(plain(await textOf(jakub.get(show))), /Pokus o zrušení/)
  })

  it('finishes a delete that lost its answer at the organiser’s next visit (14s)', async () => {
    testApp.calendar.setMode('loses')
    let answer = await cancel()
    assert.equal(answer.status, 400)
    assertDialogSays(await textOf(answer), cancelUnknownText(true))
    assert.equal(await stateOf(key), 'confirmed')

    assert.equal((await jakub.get(show)).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, CANCEL_TEXT.done)
    assertSays(page, CANCEL_TEXT.byCalendar)
    assertSays(page, CANCEL_TEXT.notHeld)
    await eventually(() => cancellationEmails() === 1)
  })

  it('finishes it at anybody’s visit, with no toast, and on the way to an edit', async () => {
    testApp.calendar.setMode('loses')
    await cancel()
    let eva = await signedIn(EVA)
    let page = await textOf(eva.get(show))
    assertSays(page, CANCEL_TEXT.notHeld)
    assert.ok(!page.includes(plain(CANCEL_TEXT.done)))
    assert.ok(!(await textOf(jakub.get(show))).includes(plain(CANCEL_TEXT.done)))

    testApp.calendar.setMode('answers')
    await confirmedMeeting([EVA.email])
    testApp.calendar.setMode('loses')
    await cancel()
    assert.equal((await jakub.get(routes.meetings.edit.href({ key }))).status, 303)
    assertSays(await textOf(jakub.get(show)), CANCEL_TEXT.done)
    assert.equal(await stateOf(key), 'cancelled')
  })

  it('tells the organiser alone that it is not known, then that it failed (14s)', async () => {
    testApp.calendar.setMode('drops')
    await cancel()
    let eva = await signedIn(EVA)

    let sentAt = await sentAgo(4)
    let page = await textOf(jakub.get(show))
    assertSays(page, cancelUnknownText(true))
    assertSays(page, cancelAttemptText(sentAt))
    assert.doesNotMatch(plain(await textOf(eva.get(show))), /Pokus o zrušení/)

    testApp.calendar.setMode('unavailable')
    assertSays(await textOf(jakub.get(show)), cancelUnknownText(false))

    testApp.calendar.setMode('answers')
    sentAt = await sentAgo(6)
    for (let visit of [1, 2]) {
      let html = await textOf(jakub.get(show))
      assertSays(html, cancelAttemptFailedText(sentAt))
      assert.ok(!html.includes(plain(cancelUnknownText(true))), `visit ${visit}`)
    }
    assert.doesNotMatch(plain(await textOf(eva.get(show))), /Pokus o zrušení/)

    assert.equal((await cancel()).status, 303)
    let cancelled = await textOf(jakub.get(show))
    assertSays(cancelled, CANCEL_TEXT.done)
    assert.doesNotMatch(plain(cancelled), /Pokus o zrušení/)
  })

  it('says no more of a failed attempt once the meeting is over, and offers no other', async () => {
    testApp.calendar.setMode('drops')
    await cancel()
    let csrf = await jakub.csrfToken(ask)
    await endEvent(key)
    let page = await textOf(jakub.get(show))
    assert.doesNotMatch(plain(page), /Pokus o zrušení/)
    assert.ok(!page.includes(ask))
    assert.equal((await jakub.get(ask)).status, 303)

    testApp.calendar.setMode('answers')
    await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
    assertSays(await textOf(jakub.get(show)), CANCEL_TEXT.over)
    assert.equal(await stateOf(key), 'confirmed')
    assert.equal(testApp.calendar.events[0]!.isDeleted, false)
  })

  it('writes the e-mails itself when the event was deleted in the calendar before', async () => {
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    assert.equal((await cancel()).status, 303)
    assert.equal(await stateOf(key), 'cancelled')
    assert.deepEqual(
      testApp.notices.outbox
        .filter((notice) => notice.kind === 'cancellation')
        .map((notice) => notice.dates),
      Array.from({ length: 3 }, () => [{ end: `${inDays(7)}T19:30`, start: `${inDays(7)}T18:00` }]),
    )
  })

  it('cancels with the event of a pending confirmation that turns out to exist', async () => {
    testApp.calendar.setMode('loses')
    key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    show = routes.meetings.show.href({ key })
    ask = routes.meetings.askCancel.href({ key })
    let csrf = await jakub.csrfToken(ask)
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    testApp.calendar.setMode('answers')

    let answer = await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
    assert.equal(answer.status, 303)
    assert.equal(await stateOf(key), 'cancelled')
    assert.equal(testApp.calendar.events.at(-1)!.isDeleted, true)
    assert.notEqual((await eventRowOf(key))?.deleted_at, null)
    assert.equal(cancellationEmails(), 0)
    assertSays(await textOf(jakub.get(show)), CANCEL_TEXT.byCalendar)
  })

  it('names nobody to tell when the organiser alone is invited', async () => {
    await confirmedMeeting([], { open_link: 'on' })
    let html = await textOf(jakub.get(ask))
    assertSays(html.replaceAll(/<[^>]+>/g, ''), 'Událost se smaže z kalendáře Schůzky spolku.')
    assert.doesNotMatch(plain(html), /Kalendář Google pošle/)
    await cancel()
    let page = await textOf(jakub.get(show))
    assertSays(page, CANCEL_TEXT.done)
    assert.ok(!page.includes(plain(CANCEL_TEXT.byCalendar)))
    assert.equal(testApp.calendar.events.at(-1)!.asked.attendees.join(), JAKUB.email)
  })
})
