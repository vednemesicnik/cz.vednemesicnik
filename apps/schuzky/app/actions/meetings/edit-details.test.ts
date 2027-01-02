import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { slots } from '../../data/schema.generated.ts'
import { MESSAGES } from '../../domain/meeting-form.ts'
import { longDay, now, stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'

import { CONFIRMED_TEXT } from './confirmed-text.ts'
import { deletedText, DETAILS_TEXT, saveUnknownText, saveWaitsText } from './edit-details-text.ts'
import { ALREADY_CANCELLED_MESSAGE, EDIT_TEXT, notSavedText, UNSAVED_TITLE } from './edit-text.ts'
import { guestsSentText } from './guest-news-text.ts'
import {
  assertSays,
  type Browser,
  confirmDate,
  create,
  drawnFields,
  endEvent,
  GUEST,
  guestBrowser,
  inDays,
  keyOf,
  onDatabase,
  organiser,
  plain,
  setEvent,
  setState,
  signedIn,
  slotIdsOf,
  startMeetings,
  stateOf,
  testApp,
  yesterday,
} from './meeting-steps.server.ts'

const TEXTS = { description: 'Program: rozpočet.', place: 'Klubovna', title: 'Schůze výboru' }

let jakub: Browser
let key: string
let show: string
let form: string
let save: string

async function confirmedMeeting(fields: Record<string, string | string[]> = {}): Promise<void> {
  key = keyOf(
    await create(jakub, {
      group: [],
      invitee: [EVA.email, GUEST],
      slot_day: [inDays(7)],
      slot_time: ['18:00'],
      ...TEXTS,
      ...fields,
    }),
  )
  show = routes.meetings.show.href({ key })
  form = routes.meetings.editDetails.href({ key })
  save = routes.meetings.saveDetails.href({ key })
  let [first] = await slotIdsOf(jakub, key)
  await confirmDate(jakub, key, first!)
  /* Takes the confirmation's toast away. */
  await jakub.get(show)
}

type Drawn = Record<string, string[]>

async function openForm(): Promise<Drawn> {
  return drawnFields(await textOf(jakub.get(form)), save)
}

/** Sends the form `drawn` with `texts` typed over it. */
function send(drawn: Drawn, texts: Partial<typeof TEXTS> = {}): Promise<Response> {
  return jakub.post(save, { ...drawn, ...texts })
}

/** Asserts the title and the place on the meeting's page and in its one event alike. */
async function assertSaved(changes: number, texts: Partial<typeof TEXTS> = {}): Promise<void> {
  let { description, place, title } = { ...TEXTS, ...texts }
  let page = await textOf(jakub.get(show))
  for (let text of [title, place, description]) assertSays(page, text)
  let entry = testApp.calendar.events.at(-1)!
  assert.equal(entry.texts.title, title)
  assert.equal(entry.texts.place, place)
  assert.ok(entry.texts.description.startsWith(description))
  assert.equal(entry.changes, changes)
}

/** Sends a cancellation whose answer never comes. */
async function cancelWithoutAnswer(): Promise<void> {
  testApp.calendar.setMode('drops')
  let csrf = await jakub.csrfToken(routes.meetings.askCancel.href({ key }))
  await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
}

describe('Changing a confirmed meeting’s texts', () => {
  beforeEach(async () => {
    await startMeetings('edit-details')
    jakub = await organiser()
    await confirmedMeeting()
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('offers the form in the menu, with the texts as they are and the date as text', async () => {
    assert.ok((await textOf(jakub.get(show))).includes(`href="${form}"`))
    let html = await textOf(jakub.get(form))
    let drawn = drawnFields(html, save)
    assert.deepEqual(drawn['title'], [TEXTS.title])
    assert.deepEqual(drawn['description'], [TEXTS.description])
    assert.deepEqual(drawn['place'], [TEXTS.place])
    let day = Temporal.PlainDate.from(inDays(7))
    assertSays(html, `${longDay(day)} ${day.year}, 18:00–19:30`)
    assertSays(html, DETAILS_TEXT.noDateLeft)
    assert.ok(!html.includes(routes.meetings.askChangeDate.href({ key })))
    assertSays(
      html,
      'Kalendář Google ji pošle všem 3 pozvaným včetně 1 hosta. Schůzky pošlou hostovi e-mail jen při změně místa.',
    )
    assert.doesNotMatch(html, /name="slot_day"/)
    assert.match(html, new RegExp(`href="${show}"[^>]*>(<[^>]+>)*Zpět na schůzku<`))
    assert.doesNotMatch(html, />Zrušit</)
    /* Brought back after a save, it is drawn anew. */
    assert.match(html, /fresh-on-return/)
  })

  it('leads to the change of the date while one is left, and says who moved the event', async () => {
    await confirmedMeeting({ slot_day: [inDays(7), inDays(8)], slot_time: ['18:00', '18:00'] })
    testApp.calendar.move(testApp.calendar.events.at(-1)!.asked.id, { hours: 1 })
    let html = await textOf(jakub.get(form))
    assert.ok(html.includes(`href="${routes.meetings.askChangeDate.href({ key })}"`))
    assert.ok(!html.includes(plain(DETAILS_TEXT.noDateLeft)))
    assertSays(html, '19:00–20:30')
    assertSays(html, CONFIRMED_TEXT.moved)
  })

  it('saves the texts into the event and the meeting alike, and Google tells the guests', async () => {
    let sent = testApp.notices.outbox.length
    let texts = { description: 'Program: volby.', place: 'Kavárna', title: 'Porada výboru' }
    let answer = await send(await openForm(), texts)
    assert.equal(answer.status, 303)
    assert.equal(new URL(answer.headers.get('location')!, 'http://localhost').pathname, show)
    let page = await textOf(jakub.get(show))
    assertSays(page, EDIT_TEXT.saved)
    assertSays(page, DETAILS_TEXT.byCalendar)
    assertSays(page, guestsSentText(1))
    await assertSaved(1, texts)
    assert.deepEqual(
      testApp.notices.outbox.slice(sent).map(({ kind, to }) => [kind, to]),
      [['meeting-changed', GUEST]],
    )
  })

  it('writes to no guest about a title and a description alone', async () => {
    let sent = testApp.notices.outbox.length
    await send(await openForm(), { description: 'Program: volby.', title: 'Porada výboru' })
    let page = await textOf(jakub.get(show))
    assertSays(page, DETAILS_TEXT.byCalendar)
    assert.doesNotMatch(plain(page), /Schůzky odeslaly/)
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('changes nothing in the calendar for a form as it was drawn', async () => {
    assert.equal((await send(await openForm())).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, EDIT_TEXT.saved)
    assert.ok(!page.includes(plain(DETAILS_TEXT.byCalendar)))
    await assertSaved(0)
  })

  it('names nobody to tell when the organiser alone is invited', async () => {
    await confirmedMeeting({ invitee: [], open_link: 'on' })
    assert.match(
      await textOf(jakub.get(form)),
      /zapíše i do kalendáře <strong[^>]*>Schůzky spolku<\/strong>\.<\/p>/,
    )
    await send(await openForm(), { place: 'Kavárna' })
    let page = await textOf(jakub.get(show))
    assertSays(page, EDIT_TEXT.saved)
    assert.ok(!page.includes(plain(DETAILS_TEXT.byCalendar)))
    await assertSaved(1, { place: 'Kavárna' })
  })

  it('shows a wrong field its error, keeps the rest and changes nothing', async () => {
    let answer = await send(await openForm(), { place: 'Kavárna', title: ' ' })
    assert.equal(answer.status, 400)
    let html = await textOf(answer)
    assertSays(html, MESSAGES.titleMissing)
    assert.match(html, /<input(?=[^>]*name="title")(?=[^>]*autofocus)[^>]*>/)
    let again = drawnFields(html, save)
    assert.deepEqual(again['place'], ['Kavárna'])
    await assertSaved(0)
    await send(again, { title: 'Porada' })
    await assertSaved(1, { place: 'Kavárna', title: 'Porada' })
  })

  it('keeps what was typed after a save that failed, and saves it the next time', async () => {
    let drawn = await openForm()
    for (let [mode, message] of [
      ['refuses', DETAILS_TEXT.refused],
      ['unavailable', DETAILS_TEXT.unavailable],
      ['drops', saveUnknownText(true, true)],
    ] as const) {
      testApp.calendar.setMode(mode)
      let answer = await send(drawn, { place: 'Kavárna' })
      assert.equal(answer.status, 400)
      let html = await textOf(answer)
      assertSays(html, message)
      assert.equal(html.includes(plain(DETAILS_TEXT.copyNow)), mode === 'unavailable')
      drawn = drawnFields(html, save)
      assert.deepEqual(drawn['place'], ['Kavárna'])
      testApp.calendar.setMode('answers')
      await assertSaved(0)
    }
    assert.equal((await send(drawn)).status, 303)
    await assertSaved(1, { place: 'Kavárna' })
  })

  it('does not claim to know while the calendar cannot be read', async (testContext) => {
    let drawn = await openForm()
    let { calendar } = testApp.calendar
    let answer: Awaited<ReturnType<typeof calendar.change>> = { status: 'lost' }
    testContext.mock.method(calendar, 'change', async () => answer)
    testContext.mock.method(calendar, 'read', async () => ({ status: 'unavailable' as const }))
    let texts = { place: 'Kavárna' }
    assertSays(await textOf(send(drawn, texts)), saveUnknownText(false, true))
    answer = { reason: 'refused', status: 'failed' }
    assertSays(await textOf(send(drawn, texts)), DETAILS_TEXT.silent)
  })

  it('finds a save whose answer was lost', async () => {
    let drawn = await openForm()
    testApp.calendar.setMode('loses')
    assert.equal((await send(drawn, { place: 'Kavárna' })).status, 303)
    testApp.calendar.setMode('answers')
    await assertSaved(1, { place: 'Kavárna' })
  })

  it('leaves a title somebody renamed in the calendar, and what another tab saved', async () => {
    let drawn = await openForm()
    await send(drawn, { description: 'Program: volby.' })
    testApp.calendar.rewrite(testApp.calendar.events[0]!.asked.id, { title: 'Přejmenováno' })
    assert.equal((await send(drawn, { place: 'Kavárna' })).status, 303)
    let { texts } = testApp.calendar.events[0]!
    assert.equal(texts.title, 'Přejmenováno')
    assert.equal(texts.place, 'Kavárna')
    assert.ok(texts.description.startsWith('Program: volby.'))
    assertSays(await textOf(jakub.get(show)), TEXTS.title)
  })

  it('shows what was typed as text once the event was deleted in the calendar', async () => {
    let drawn = await openForm()
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    let answer = await send(drawn, { place: 'Kavárna' })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, deletedText(true))
    assertSays(html, UNSAVED_TITLE)
    assertSays(html, 'Kavárna')
    assert.equal(await stateOf(key), 'pick')

    /* Nothing changed: the meeting's page says by itself what happened. */
    assert.equal((await send(drawn)).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, CONFIRMED_TEXT.deleted)
    assert.ok(!page.includes(plain(DETAILS_TEXT.notSaved)))
    /* An emptied text is a change with nothing to show. */
    assert.equal((await send(drawn, { place: '' })).status, 303)
    assertSays(await textOf(jakub.get(show)), DETAILS_TEXT.notSaved)

    await onDatabase((database) =>
      database.updateMany(slots, { starts_at: yesterday() }, { where: { meeting_key: key } }),
    )
    html = await textOf(send(drawn, { place: 'Kavárna' }))
    assertSays(html, deletedText(false))
    assert.doesNotMatch(html, /potvrďte/)
  })

  it('saves nothing once the meeting is over or cancelled, and says so', async () => {
    let drawn = await openForm()
    await endEvent(key)
    assert.ok(!(await textOf(jakub.get(show))).includes(form))
    assert.equal((await jakub.get(form)).status, 303)
    for (let title of ['Porada', ' ']) {
      let late = await send(drawn, { place: 'Kavárna', title })
      assert.equal(late.status, 409)
      assertSays(await textOf(late), `${DETAILS_TEXT.over} ${DETAILS_TEXT.notSaved}`)
    }
    assert.equal((await send(drawn)).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, DETAILS_TEXT.over)
    assert.ok(!page.includes(plain(DETAILS_TEXT.notSaved)))
    await send(drawn, { place: '' })
    assertSays(await textOf(jakub.get(show)), `${DETAILS_TEXT.over} ${DETAILS_TEXT.notSaved}`)
    assert.equal(testApp.calendar.events[0]!.changes, 0)

    await confirmedMeeting()
    drawn = await openForm()
    await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: drawn['_csrf']! })
    let answer = await send(drawn, { place: 'Kavárna' })
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), notSavedText(ALREADY_CANCELLED_MESSAGE))
    assert.equal((await send(drawn)).status, 303)
    page = await textOf(jakub.get(show))
    assertSays(page, DETAILS_TEXT.alreadyCancelled)
    assert.ok(!page.includes(plain(DETAILS_TEXT.notSaved)))
    assert.equal(testApp.calendar.events.at(-1)!.changes, 0)
  })

  it('says that the event is gone once voting was extended in another tab', async () => {
    let drawn = await openForm()
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    await jakub.get(show)
    await setState(key, 'voting')
    let answer = await send(drawn, { place: 'Kavárna' })
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), deletedText(true))
    assert.equal((await send(drawn)).status, 303)
    assert.ok(!(await textOf(jakub.get(show))).includes(plain(DETAILS_TEXT.over)))
  })

  it('waits for a cancellation nobody knows the end of, with everything typed kept', async () => {
    await confirmedMeeting({ slot_day: [inDays(7), inDays(8)], slot_time: ['18:00', '18:00'] })
    let drawn = await openForm()
    await cancelWithoutAnswer()
    assert.ok(!(await textOf(jakub.get(show))).includes(form))
    assert.equal((await jakub.get(form)).status, 303)
    for (let [mode, isCalendarAnswering] of [
      ['answers', true],
      ['unavailable', false],
    ] as const) {
      testApp.calendar.setMode(mode)
      let answer = await send(drawn, { place: 'Kavárna' })
      assert.equal(answer.status, 409)
      let html = await textOf(answer)
      assertSays(html, saveWaitsText(isCalendarAnswering, true))
      /* Another date is left, though it cannot be chosen now. */
      assert.ok(!html.includes(plain(DETAILS_TEXT.noDateLeft)))
      assert.ok(!html.includes(routes.meetings.askChangeDate.href({ key })))
      assert.deepEqual(drawnFields(html, save)['place'], ['Kavárna'])

      let untouched = await send(drawn)
      assert.equal(untouched.status, 409)
      html = await textOf(untouched)
      assertSays(html, saveWaitsText(isCalendarAnswering, false))
      assert.ok(!html.includes(plain(DETAILS_TEXT.notSaved)))
    }

    testApp.calendar.setMode('answers')
    let sentAt = stamp(now().subtract({ minutes: 6 }))
    await setEvent(key, { delete_sent_at: sentAt })
    assert.equal((await send(drawn, { place: 'Kavárna' })).status, 303)
    assert.doesNotMatch(plain(await textOf(jakub.get(show))), /Pokus o zrušení/)
    await assertSaved(1, { place: 'Kavárna' })
  })

  it('is the organiser’s alone', async () => {
    let drawn = await openForm()
    for (let browser of [await signedIn(EVA), await guestBrowser(key)]) {
      assert.ok(!(await textOf(browser.get(show))).includes(form))
      assert.equal((await browser.get(form)).status, 403)
      /* A confirmed meeting draws a guest no form, so the token is one of a vote before it. */
      await setState(key, 'voting')
      let csrf = await browser.csrfToken(show)
      await setState(key, 'confirmed')
      let answer = await browser.post(save, { ...drawn, _csrf: csrf, place: 'Kavárna' })
      assert.equal(answer.status, 403)
    }
    let stranger = testApp.browser()
    let asked = await stranger.get(form)
    assert.equal(asked.status, 303)
    assert.match(asked.headers.get('location') ?? '', /\/sign-in/)
    await assertSaved(0)
  })

  it('is not there while the meeting votes', async () => {
    key = keyOf(await create(jakub, { group: [], invitee: [JAKUB.email, EVA.email] }))
    let voting = routes.meetings.editDetails.href({ key })
    let answer = await jakub.get(voting)
    assert.equal(answer.status, 303)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.ok(!page.includes(voting))
    assert.ok(page.includes(routes.meetings.edit.href({ key })))
  })
})
