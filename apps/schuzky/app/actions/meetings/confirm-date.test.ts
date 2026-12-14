import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { BEGUN_LABEL } from '../../domain/public/estimate-words.ts'
import { CHOSEN_LABELS } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'
import { MEET_FIELD } from './confirm-dialog.tsx'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import { CONFIRMED_TEXT } from './confirmed-text.ts'
import {
  confirmDate,
  create,
  eventRowOf,
  GUEST,
  guestBrowser,
  keyOf,
  organiser,
  plain,
  setState,
  signedIn,
  slotIdsOf,
  startMeetings,
  stateOf,
  testApp,
  vote,
  write,
  yesterday,
} from './meeting-steps.server.ts'

/** The Meet box of `14c`, checked. */
const meetChecked = new RegExp(`<input(?=[^>]*name="${MEET_FIELD}")(?=[^>]*checked)[^>]*>`)

describe('Confirming a date into the association’s calendar (14c–14e)', () => {
  beforeEach(async () => {
    await startMeetings('confirm')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('asks only the organiser, and only for a date the meeting proposes', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    let ask = routes.meetings.askConfirm.href({ key, slot: String(first) })

    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, /Potvrdit [^<]+, 18:00–19:30\?/)
    /* The box follows the meeting, created without Meet. */
    assert.doesNotMatch(dialog, meetChecked)

    let eva = await signedIn(EVA)
    assert.equal((await eva.get(ask)).status, 403)
    let csrf = await eva.csrfToken(routes.meetings.show.href({ key }))
    let post = routes.meetings.confirm.href({ key, slot: String(first) })
    assert.equal((await eva.post(post, { _csrf: csrf, [MEET_FIELD]: 'on' })).status, 403)
    assert.equal(testApp.calendar.events.length, 0)

    let unknown = await jakub.get(routes.meetings.askConfirm.href({ key, slot: '999999' }))
    assert.equal(unknown.status, 303)
  })

  it('creates the event first and confirms the meeting after Google’s answer', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first, second] = await slotIdsOf(jakub, key)

    let response = await confirmDate(jakub, key, first!)
    assert.equal(response.status, 303)
    assert.equal(response.headers.get('Location'), `/m/${key}`)
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      new RegExp(plain(CONFIRM_MESSAGES.confirmed).replaceAll('.', '\\.')),
    )
    assert.equal(await stateOf(key), 'confirmed')
    let [entry] = testApp.calendar.events
    assert.deepEqual(entry?.asked.attendees, [JAKUB.email, EVA.email, GUEST])
    assert.equal(entry?.asked.hasMeet, true)
    assert.equal(entry?.asked.guestsCanSeeOtherGuests, true)
    assert.match(entry?.asked.description ?? '', new RegExp(`/m/${key}$`))

    /* A second confirmation finds the meeting confirmed already. */
    let again = await confirmDate(jakub, key, second!, true, routes.meetings.show.href({ key }))
    assert.equal(again.status, 303)
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      new RegExp(plain(CONFIRM_MESSAGES.already).replaceAll('.', '\\.')),
    )
    assert.equal(testApp.calendar.events.length, 1)
  })

  it('changes nothing and says so when the calendar refuses or is unavailable (14k)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)

    testApp.calendar.setMode('refuses')
    let refused = await confirmDate(jakub, key, first!)
    assert.equal(refused.status, 400)
    let refusedPage = await textOf(refused)
    assert.match(refusedPage, /Událost nevznikla a žádná pozvánka neodešla\./)
    /* The dialog keeps the organiser's choice of Meet. */
    assert.match(refusedPage, meetChecked)

    testApp.calendar.setMode('unavailable')
    let unavailable = await confirmDate(jakub, key, first!, false)
    assert.equal(unavailable.status, 400)
    let page = await textOf(unavailable)
    assert.match(page, /Do kalendáře spolku teď nelze zapisovat\./)
    assert.doesNotMatch(page, meetChecked)

    assert.equal(testApp.calendar.events.length, 0)
    assert.equal(await eventRowOf(key), undefined)
    assert.equal(await stateOf(key), 'voting')
  })

  it('creates one event when the answer is lost, and finishes it when the meeting is opened', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first, second] = await slotIdsOf(jakub, key)

    testApp.calendar.setMode('loses')
    let lost = await confirmDate(jakub, key, first!)
    assert.equal(lost.status, 400)
    assert.match(await textOf(lost), /Zatím není jasné, jestli událost vznikla/)
    assert.equal(await stateOf(key), 'voting')

    /* A second tab while Google may still be answering calls nothing. */
    testApp.calendar.setMode('answers')
    let secondTab = await confirmDate(jakub, key, second!)
    assert.equal(secondTab.status, 409)
    assert.equal(testApp.calendar.events.length, 1)

    /* An invitee opening the meeting finishes it without a toast; the organiser gets one. */
    let eva = await signedIn(EVA)
    let evaPage = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.doesNotMatch(
      evaPage,
      new RegExp(plain(CONFIRM_MESSAGES.confirmed).replaceAll('.', '\\.')),
    )
    assert.equal(await stateOf(key), 'confirmed')
    assert.equal(testApp.calendar.events.length, 1)
    assert.equal((await eventRowOf(key))?.['status'], 'created')
  })

  it('follows an event moved or deleted in the calendar when the meeting is opened', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    let id = testApp.calendar.events[0]!.asked.id
    let startsAt = String((await eventRowOf(key))?.['starts_at'])

    testApp.calendar.move(id, { hours: 1 })
    await jakub.get(routes.meetings.show.href({ key }))
    let moved = await eventRowOf(key)
    assert.notEqual(moved?.['starts_at'], startsAt)
    assert.equal(moved?.['is_moved'], 1)

    testApp.calendar.remove(id)
    /* Somebody who only holds the key asks Google nothing and changes nothing. */
    await testApp.browser().get(routes.meetings.show.href({ key }))
    assert.equal(await stateOf(key), 'confirmed')
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.equal(await stateOf(key), 'pick')
    assert.match(page, /Vyberte termín/)
    assert.notEqual((await eventRowOf(key))?.['deleted_at'], null)
  })

  it('gives the organiser Vybrat under each date, and nobody else (14a)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    let ask = routes.meetings.askConfirm.href({ key, slot: String(first) })

    let own = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.ok(own.includes(`href="${ask}"`))
    assert.match(own, /aria-label="Vybrat [^"]+, 18:00–19:30"/)

    let eva = await signedIn(EVA)
    let evas = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.ok(!evas.includes(`href="${ask}"`))
  })

  it('shows a confirmed meeting its date, its event and its chosen column (14e)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    let show = routes.meetings.show.href({ key })

    let own = plain(await textOf(jakub.get(show)))
    assert.match(own, /, 18:00–19:30</)
    assert.ok(own.includes(plain(CONFIRMED_TEXT.openCalendar)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.openMeet)))
    assert.doesNotMatch(own, /mění v Kalendáři Google/)
    assert.ok(own.includes(CHOSEN_LABELS.chosen))
    assert.ok(own.includes('3 pozvaní'))
    assert.doesNotMatch(own, /aria-label="Vybrat /)

    let guest = plain(await textOf((await guestBrowser(key)).get(show)))
    assert.match(guest, /Host · <strong>ondra\.cerny@external\.test<\/strong>/)
    assert.ok(guest.includes(plain(CONFIRMED_TEXT.guest)))
    assert.ok(!guest.includes(plain(CONFIRMED_TEXT.openCalendar)))
    assert.ok(!guest.includes(plain(CONFIRMED_TEXT.calendar)))

    testApp.calendar.move(testApp.calendar.events[0]!.asked.id, { hours: 1 })
    let moved = plain(await textOf(jakub.get(show)))
    assert.ok(moved.includes(plain(CONFIRMED_TEXT.moved)))
    assert.ok(moved.includes(CHOSEN_LABELS.moved))
    assert.match(moved, /, 19:00–20:30</)
  })

  it('tells the organiser and the invitees that the event was deleted (14b, 13g)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    let show = routes.meetings.show.href({ key })

    let own = plain(await textOf(jakub.get(show)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.deletedAgain)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.deleted)))

    let eva = await signedIn(EVA)
    let evas = plain(await textOf(eva.get(show)))
    assert.ok(evas.includes(plain(CONFIRMED_TEXT.void)))
    assert.ok(evas.includes(plain(CONFIRMED_TEXT.organiserPicks)))
    assert.ok(!evas.includes(plain(CONFIRMED_TEXT.deleted)))
  })

  it('says a date has begun, every date has, or the meeting no longer waits (14b, 14k)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first, second] = await slotIdsOf(jakub, key)
    await vote(jakub, key, ['yes', 'maybe'])
    await write(sql`UPDATE slots SET starts_at = ${yesterday()} WHERE id = ${first!}`)

    let page = plain(await textOf(jakub.get(routes.meetings.show.href({ key }))))
    assert.ok(page.includes(BEGUN_LABEL))
    assert.ok(page.includes(plain(CONFIRMED_TEXT.begunSkipped)))
    assert.ok(!page.includes(`/m/${key}/confirm/${first}"`))
    assert.ok(page.includes(`/m/${key}/confirm/${second}"`))

    let show = routes.meetings.show.href({ key })
    /* The dialog of a begun date is not drawn; a send from a page drawn before is refused. */
    let begun = await jakub.get(routes.meetings.askConfirm.href({ key, slot: String(first) }))
    assert.equal(begun.status, 303)
    assert.equal((await confirmDate(jakub, key, first!, true, show)).status, 303)
    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRM_MESSAGES.begun)))

    await write(sql`UPDATE slots SET starts_at = ${yesterday('20:00')} WHERE id = ${second!}`)
    await confirmDate(jakub, key, second!, true, show)
    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRM_MESSAGES.allBegun)))

    await setState(key, 'cancelled')
    await confirmDate(jakub, key, second!, true, show)
    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRM_MESSAGES.notOpen)))
  })

  it('asks the second tab to wait, as information, not an error (14k)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    let waiting = plain(await textOf(confirmDate(jakub, key, first!)))
    let callout = new RegExp(
      `data-tone="info"[^>]*>(?:(?!data-tone)[\\s\\S])*${plain(CONFIRM_MESSAGES.inFlight).slice(0, 30)}`,
    )
    assert.match(waiting, callout)
  })

  it('waits for the Meet link, and stops pointing a guest at the invitation once it is over (14e)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMeetLate(true)
    await confirmDate(jakub, key, first!)
    let show = routes.meetings.show.href({ key })

    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRMED_TEXT.meetPending)))
    testApp.calendar.makeMeet(testApp.calendar.events[0]!.asked.id)
    assert.ok(plain(await textOf(jakub.get(show))).includes(plain(CONFIRMED_TEXT.openMeet)))

    let guest = await guestBrowser(key)
    assert.ok(plain(await textOf(guest.get(show))).includes(plain(CONFIRMED_TEXT.guest)))
    await write(
      sql`UPDATE calendar_events SET starts_at = ${yesterday()}, ends_at = ${yesterday('19:30')}
        WHERE meeting_key = ${key}`,
    )
    assert.ok(!plain(await textOf(guest.get(show))).includes(plain(CONFIRMED_TEXT.guest)))
  })

  it('says no date is left once the deleted event’s meeting has none ahead (14b, 13g, 13h)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    /* The dates in 7 and 14 days are over, and stay a week apart. */
    await write(
      sql`UPDATE slots SET starts_at = strftime('%Y-%m-%dT%H:%M', starts_at, '-15 days')
        WHERE meeting_key = ${key}`,
    )

    let own = plain(await textOf(jakub.get(show)))
    assert.ok(own.includes(plain(CONFIRMED_TEXT.deleted)))
    assert.ok(!own.includes(plain(CONFIRMED_TEXT.deletedAgain)))

    let eva = await signedIn(EVA)
    assert.ok(plain(await textOf(eva.get(show))).includes(plain(CONFIRMED_TEXT.noDateLeft)))

    let guest = plain(await textOf((await guestBrowser(key)).get(show)))
    assert.match(guest, /Host · <strong>ondra\.cerny@external\.test<\/strong>/)
  })
})
