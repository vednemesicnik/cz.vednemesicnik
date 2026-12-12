import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { longDay, now, stamp } from '../../domain/time.ts'
import { CHOSEN_LABELS } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'

import { SLOT_FIELD } from './change-date-dialog.tsx'
import {
  CHANGE_DATE_TEXT,
  changeUnknownText,
  changeWaitsText,
  votersText,
} from './change-date-text.ts'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import { CONFIRMED_TEXT } from './confirmed-text.ts'
import {
  assertSays,
  type Browser,
  confirmDate,
  create,
  drawnFields,
  GUEST,
  guestBrowser,
  inDays,
  keyOf,
  organiser,
  plain,
  signedIn,
  slotIdsOf,
  startMeetings,
  stateOf,
  testApp,
  vote,
  write,
  yesterday,
} from './meeting-steps.server.ts'

let jakub: Browser
let key: string
let show: string
let ask: string
let first: number
let second: number
let third: number

/** Confirms the first of `days`, at 18:00–19:30, after the organiser's vote in `votes`. */
async function confirmedMeeting(
  fields: Record<string, string | string[]> = {},
  days = [7, 8, 9],
  votes: string[] = ['yes', 'maybe', 'yes'],
): Promise<void> {
  key = keyOf(
    await create(jakub, {
      group: [],
      invitee: [EVA.email, GUEST],
      slot_day: days.map(inDays),
      slot_time: days.map(() => '18:00'),
      ...fields,
    }),
  )
  show = routes.meetings.show.href({ key })
  ask = routes.meetings.askChangeDate.href({ key })
  ;[first, second, third] = (await slotIdsOf(jakub, key)) as [number, number, number]
  if (votes.length > 0) await vote(jakub, key, votes)
  await confirmDate(jakub, key, first)
  /* Takes the confirmation's toast away. */
  await jakub.get(show)
}

/** The change dialog as it is drawn now, its fields as its form would send them. */
async function openDialog(): Promise<Record<string, string[]>> {
  return drawnFields(await textOf(jakub.get(ask)), routes.meetings.changeDate.href({ key }))
}

/** Sends the dialog `drawn` with the date `slot` chosen. */
function send(drawn: Record<string, string[]>, slot?: number): Promise<Response> {
  return jakub.post(routes.meetings.changeDate.href({ key }), {
    ...drawn,
    ...(slot === undefined ? {} : { [SLOT_FIELD]: String(slot) }),
  })
}

let windowIn = (days: number, time = '18:00–19:30') =>
  `${longDay(Temporal.PlainDate.from(inDays(days)))}, ${time}`

/** The markup of the dialog in `html`. */
function dialogOf(html: string): string {
  return html.slice(html.indexOf('role="dialog"'))
}

/** The words of the dialog in `html`. */
function dialogText(html: string): string {
  return dialogOf(html).replaceAll(/<[^>]+>/g, '')
}

/** Whether the choice of the date `slot` is drawn chosen. */
function isChosen(html: string, slot: number): boolean {
  return new RegExp(`<input(?=[^>]*value="${slot}")(?=[^>]* checked)[^>]*>`).test(dialogOf(html))
}

/** Asserts that the calendar's one event starts in `days` days, after `changes` changes. */
function assertEventStands(days: number, changes: number): void {
  let [entry] = testApp.calendar.events
  assert.equal(testApp.calendar.events.length, 1)
  assert.equal(entry?.stored.start.toString(), `${inDays(days)}T18:00:00`)
  assert.equal(entry?.changes, changes)
}

describe('Changing a confirmed date (14w–14y)', () => {
  beforeEach(async () => {
    await startMeetings('change-date')
    jakub = await organiser()
    await confirmedMeeting()
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('offers the other dates with their votes, none of them chosen (14w)', async () => {
    assert.ok((await textOf(jakub.get(show))).includes(`href="${ask}"`))
    let html = await textOf(jakub.get(ask))
    let dialog = dialogOf(html)
    let text = dialogText(html)
    assertSays(text, `${CHANGE_DATE_TEXT.current} ${windowIn(7)}`)
    assertSays(text, votersText(1, 3))
    assert.match(
      plain(text),
      new RegExp(
        `${windowIn(8)}0 Můžu · 1 Když to bude nutné · 0 Nemůžu` +
          `${windowIn(9)}Nejvíc Můžu1 Můžu · 0 Když to bude nutné · 0 Nemůžu`,
      ),
    )
    assertSays(text, 'Kalendář Google pošle změnu termínu všem 3 pozvaným včetně 1 hosta.')
    assert.doesNotMatch(dialog, /type="radio"[^>]* checked/)
    assert.doesNotMatch(dialog, / checked[^>]*type="radio"/)
    /* The focus starts on the first date. */
    assert.match(dialog, new RegExp(`<input(?=[^>]*value="${second}")(?=[^>]*autofocus)[^>]*>`))
    assert.equal(dialog.match(/autofocus/g)?.length, 1)
  })

  it('is the organiser’s alone', async () => {
    let drawn = await openDialog()
    let eva = await signedIn(EVA)
    assert.ok(!(await textOf(eva.get(show))).includes(ask))
    assert.equal((await eva.get(ask)).status, 403)
    let csrf = await eva.csrfToken(show)
    let post = routes.meetings.changeDate.href({ key })
    let refused = await eva.post(post, { ...drawn, _csrf: csrf, [SLOT_FIELD]: String(second) })
    assert.equal(refused.status, 403)
    assertEventStands(7, 0)
  })

  it('moves the same event and the meeting with it, and says who tells people (14y)', async () => {
    let sent = testApp.notices.outbox.length
    let answer = await send(await openDialog(), third)
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('Location'), show)
    assertEventStands(9, 1)
    assert.equal(testApp.notices.outbox.length, sent)

    let page = await textOf(jakub.get(show))
    assertSays(page, CHANGE_DATE_TEXT.done)
    assertSays(page, CHANGE_DATE_TEXT.byCalendar)
    for (let browser of [jakub, await signedIn(EVA), await guestBrowser(key)]) {
      let drawn = plain(await textOf(browser.get(show)))
      let day = Temporal.PlainDate.from(inDays(9))
      assertSays(drawn, `${longDay(day)} ${day.year}, 18:00–19:30`)
      assert.ok(drawn.includes(CHOSEN_LABELS.chosen))
      assert.ok(!drawn.includes(plain(CONFIRMED_TEXT.moved)))
    }
    /* The date it stood on is on offer again. */
    assertSays(dialogText(await textOf(jakub.get(ask))), windowIn(7))
  })

  it('asks for a date when none was chosen, and sends nothing', async () => {
    let answer = await send(await openDialog())
    assert.equal(answer.status, 400)
    let html = await textOf(answer)
    assertSays(dialogOf(html), CHANGE_DATE_TEXT.missing)
    assert.match(html, new RegExp(`<input(?=[^>]*value="${second}")(?=[^>]*autofocus)[^>]*>`))
    assertEventStands(7, 0)
  })

  it('keeps the dialog and its choice after a change that failed (14x)', async () => {
    let drawn = await openDialog()
    for (let [mode, message] of [
      ['refuses', CHANGE_DATE_TEXT.refused],
      ['unavailable', CHANGE_DATE_TEXT.unavailable],
      ['drops', changeUnknownText(true, true)],
    ] as const) {
      testApp.calendar.setMode(mode)
      let answer = await send(drawn, third)
      assert.equal(answer.status, 400)
      let html = await textOf(answer)
      assertSays(dialogOf(html), message)
      assert.ok(isChosen(html, third))
      assertEventStands(7, 0)
      assert.equal(await stateOf(key), 'confirmed')
    }
    testApp.calendar.setMode('answers')
    assert.equal((await send(drawn, third)).status, 303)
    assertEventStands(9, 1)
  })

  it('claims nothing of the date while the calendar cannot be read (14x)', async (t) => {
    let drawn = await openDialog()
    let { calendar } = testApp.calendar
    let answer: Awaited<ReturnType<typeof calendar.change>> = { status: 'lost' }
    t.mock.method(calendar, 'change', async () => answer)
    t.mock.method(calendar, 'read', async () => ({ status: 'unavailable' as const }))
    assertSays(dialogOf(await textOf(send(drawn, third))), changeUnknownText(false, true))
    answer = { reason: 'refused', status: 'failed' }
    assertSays(dialogOf(await textOf(send(drawn, third))), CHANGE_DATE_TEXT.silent)
  })

  it('finds a change whose answer was lost, and sends it no second time', async () => {
    let drawn = await openDialog()
    testApp.calendar.setMode('loses')
    assert.equal((await send(drawn, third)).status, 303)
    assertSays(await textOf(jakub.get(show)), CHANGE_DATE_TEXT.byCalendar)

    /* A second tab drawn before asks for the same date: nothing new is told to anybody. */
    assert.equal((await send(drawn, third)).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, CHANGE_DATE_TEXT.done)
    assert.ok(!page.includes(plain(CHANGE_DATE_TEXT.byCalendar)))
    assertEventStands(9, 1)
  })

  it('asks again when the date changed elsewhere meanwhile, with nothing chosen', async () => {
    let drawn = await openDialog()
    testApp.calendar.move(testApp.calendar.events[0]!.asked.id, { hours: 1 })
    let answer = await send(drawn, third)
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    let dialog = dialogOf(html)
    assertSays(dialog, CHANGE_DATE_TEXT.elsewhere)
    assertSays(dialogText(html), windowIn(7, '19:00–20:30'))
    assertSays(dialog, CONFIRMED_TEXT.moved)
    assert.ok(!isChosen(html, third))
    assert.equal(testApp.calendar.events[0]!.changes, 0)

    /* The answer carries the time it shows, so the next sending goes through. */
    let next = drawnFields(html, routes.meetings.changeDate.href({ key }))
    assert.equal((await send(next, first)).status, 303)
    assertEventStands(7, 1)
  })

  it('writes the only date left as text, and sends it without a choice', async () => {
    await testApp.close()
    await startMeetings('change-date-last')
    jakub = await organiser()
    await confirmedMeeting({}, [7, 8], [])
    let html = await textOf(jakub.get(ask))
    let dialog = dialogOf(html)
    assert.doesNotMatch(dialog, /type="radio"/)
    assertSays(dialogText(html), windowIn(8))
    assertSays(dialog, votersText(0, 3))
    assert.doesNotMatch(plain(dialog), /Můžu ·/)
    assert.match(dialog, /<a(?=[^>]*autofocus)[^>]*>Zpět</)

    let drawn = drawnFields(html, routes.meetings.changeDate.href({ key }))
    testApp.calendar.move(testApp.calendar.events[0]!.asked.id, { days: 1 })
    testApp.calendar.move(testApp.calendar.events[0]!.asked.id, { days: 6 })
    await write(sql`UPDATE slots SET starts_at = ${yesterday()} WHERE id = ${first}`)
    let answer = await send(drawn)
    assert.equal(answer.status, 409)
    assertSays(dialogOf(await textOf(answer)), CHANGE_DATE_TEXT.elsewhereLastDate)
    assert.equal((await send(await openDialog())).status, 303)
    assertEventStands(8, 1)
  })

  it('asks for no choice where a single date is left meanwhile', async () => {
    let drawn = await openDialog()
    await write(sql`UPDATE slots SET starts_at = ${yesterday()} WHERE id = ${second}`)
    let answer = await send(drawn)
    assert.equal(answer.status, 400)
    let text = dialogText(await textOf(answer))
    assertSays(text, windowIn(9))
    assert.ok(!text.includes(plain(CHANGE_DATE_TEXT.missing)))
    /* Its counts stand alone, with no line about who voted. */
    assert.ok(!text.includes(plain(votersText(1, 3))))
  })

  it('names nobody to tell when the organiser alone is invited', async () => {
    await testApp.close()
    await startMeetings('change-date-alone')
    jakub = await organiser()
    await confirmedMeeting({ invitee: [], open_link: 'on' })
    assert.equal(testApp.calendar.events[0]!.asked.attendees.join(), JAKUB.email)
    assert.doesNotMatch(plain(dialogOf(await textOf(jakub.get(ask)))), /Kalendář Google pošle/)
    await send(await openDialog(), second)
    let page = await textOf(jakub.get(show))
    assertSays(page, CHANGE_DATE_TEXT.done)
    assert.ok(!page.includes(plain(CHANGE_DATE_TEXT.byCalendar)))
  })

  it('says why on the page when the date can no more be changed (14x)', async () => {
    let drawn = await openDialog()
    await write(sql`UPDATE slots SET starts_at = ${yesterday()} WHERE id = ${second}`)
    assert.equal((await send(drawn, second)).status, 303)
    assertSays(await textOf(jakub.get(show)), CONFIRM_MESSAGES.begun)

    await write(sql`UPDATE slots SET starts_at = ${yesterday('20:00')} WHERE id = ${third}`)
    await send(drawn, third)
    let page = await textOf(jakub.get(show))
    assertSays(page, CHANGE_DATE_TEXT.noneLeft)
    assert.ok(!page.includes(ask))
    assert.equal((await jakub.get(ask)).status, 303)
    assertEventStands(7, 0)
  })

  it('leaves an event deleted in the calendar to the page, with no toast (14b)', async () => {
    let drawn = await openDialog()
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    assert.equal((await send(drawn, third)).status, 303)
    assert.equal(await stateOf(key), 'pick')
    let page = await textOf(jakub.get(show))
    assertSays(page, CONFIRMED_TEXT.deleted)
    assert.doesNotMatch(plain(page), /Termín už nelze změnit/)
  })

  it('moves nothing once the meeting is over or cancelled, and says so', async () => {
    let drawn = await openDialog()
    let { _csrf } = drawn
    await write(
      sql`UPDATE calendar_events SET starts_at = ${yesterday()}, ends_at = ${yesterday('19:30')}
        WHERE meeting_key = ${key}`,
    )
    assert.ok(!(await textOf(jakub.get(show))).includes(ask))
    await send(drawn, third)
    assertSays(await textOf(jakub.get(show)), CHANGE_DATE_TEXT.over)

    await confirmedMeeting()
    drawn = await openDialog()
    await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: _csrf! })
    await jakub.get(show)
    await send(drawn, third)
    assertSays(await textOf(jakub.get(show)), CHANGE_DATE_TEXT.cancelled)
    assert.equal(testApp.calendar.events.at(-1)!.changes, 0)
  })

  it('waits for a cancellation nobody knows the end of, then is on offer again', async () => {
    let drawn = await openDialog()
    testApp.calendar.setMode('drops')
    await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: drawn['_csrf']! })
    assert.ok(!(await textOf(jakub.get(show))).includes(ask))
    for (let [mode, isCalendarAnswering] of [
      ['answers', true],
      ['unavailable', false],
    ] as const) {
      testApp.calendar.setMode(mode)
      assert.equal((await send(drawn, third)).status, 303)
      assertSays(await textOf(jakub.get(show)), changeWaitsText(isCalendarAnswering))
    }
    assert.equal((await send(drawn)).status, 303)
    assertSays(await textOf(jakub.get(show)), changeWaitsText(true))

    testApp.calendar.setMode('answers')
    let sentAt = stamp(now().subtract({ minutes: 6 }))
    await write(
      sql`UPDATE calendar_events SET delete_sent_at = ${sentAt} WHERE meeting_key = ${key}`,
    )
    assert.ok((await textOf(jakub.get(show))).includes(ask))
    assert.equal((await send(drawn, third)).status, 303)
    assert.doesNotMatch(plain(await textOf(jakub.get(show))), /Pokus o zrušení/)
    assertEventStands(9, 1)
  })
})
