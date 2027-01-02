import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readDialogReturn } from '@vednemesicnik/server-kit/fixtures/dialog-return.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { longDay, now, stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'

import { CHOSEN_LABELS } from '../../domain/votes.ts'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import {
  CANCEL_TEXT,
  cancellationsSentText,
  cancelledDateText,
  cancellingWaitsText,
  cancelOpenLinkText,
  cancelRecipientsText,
} from './cancel-text.ts'
import { ALREADY_CANCELLED_MESSAGE, NOT_SAVED_MESSAGE, notSavedText } from './edit-text.ts'
import { INVITE_TEXT } from './invitation-text.ts'
import { UNREACHED_ONCE, UNREACHED_TEXT } from './unreached-text.ts'
import {
  assertSays,
  type Browser,
  confirmDate,
  create,
  GUEST,
  guestBrowser,
  guestLinkPath,
  inDays,
  invite,
  inviteeEmails,
  KAREL,
  keyOf,
  leaveEmails,
  moveSlot,
  openEdit,
  organiser,
  plain,
  saveEdit,
  setDeadline,
  setMeeting,
  signedIn,
  slotIdsOf,
  startMeetings,
  stateOf,
  testApp,
  vote,
  votesOf,
} from './meeting-steps.server.ts'

/** Sends _Zrušit schůzku_ from its dialog, or from `from` when the dialog is drawn no more. */
async function cancelMeeting(
  browser: Browser,
  key: string,
  from = routes.meetings.askCancel.href({ key }),
): Promise<Response> {
  let csrf = await browser.csrfToken(from)
  return browser.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
}

/** The cancellation e-mails in the outbox, in the order they left. */
function cancellations() {
  return testApp.notices.outbox.filter((notice) => notice.kind === 'cancellation')
}

describe('the words of cancelling (14q, 14t)', () => {
  it('counts the recipients, and says those without a vote are among them', () => {
    assert.deepEqual(
      [
        cancelRecipientsText(0, 0),
        cancelRecipientsText(1, 0),
        cancelRecipientsText(1, 1),
        cancelRecipientsText(8, 0),
        cancelRecipientsText(8, 3),
        cancellationsSentText(1),
        cancellationsSentText(2),
      ].map(plain),
      [
        'Kromě vás není nikdo pozvaný. E-mail o zrušení proto neodejde.',
        'Aplikace pošle e-mail o zrušení 1 dalšímu pozvanému.',
        'Aplikace pošle e-mail o zrušení 1 dalšímu pozvanému bez hlasu.',
        'Aplikace pošle e-mail o zrušení 8 dalším pozvaným.',
        'Aplikace pošle e-mail o zrušení 8 dalším pozvaným, i těm, kteří nehlasovali.',
        'E-mail o zrušení odešel 1 člověku.',
        'E-mail o zrušení odešel 2 lidem.',
      ],
    )
  })

  it('says when to try again by whether the calendar answers (14r)', () => {
    assert.match(plain(cancellingWaitsText(true)), /^Zkuste schůzku zrušit znovu za 5 minut\./)
    assert.match(plain(cancellingWaitsText(false)), /Kalendář Google teď neodpovídá/)
  })
})

describe('Cancelling a meeting before its date is confirmed (14q–14v)', () => {
  beforeEach(async () => {
    await startMeetings('cancel')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('asks the organiser alone, last in ⋯, and says who is told (14q)', async () => {
    let jakub = await organiser()
    let key = keyOf(
      await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST], open_link: 'on' }),
    )
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    let ask = routes.meetings.askCancel.href({ key })
    let show = routes.meetings.show.href({ key })
    let page = await textOf(jakub.get(show))
    assert.ok(page.lastIndexOf(`href="${ask}"`) > page.indexOf('Upravit schůzku'))
    assert.match(page, /Zrušit schůzku…/)
    /* The focus goes back to „⋯“ once the dialog is closed. */
    assert.deepEqual(readDialogReturn(page, ask), {
      hasHeading: true,
      isDrawn: true,
      openers: ['item of a menu'],
    })

    let dialog = await textOf(jakub.get(ask))
    assertSays(dialog, CANCEL_TEXT.title)
    assertSays(dialog, cancelRecipientsText(3, 2))
    assertSays(dialog, cancelOpenLinkText(3))
    assertSays(dialog, CANCEL_TEXT.final)

    let eva = await signedIn(EVA)
    assert.ok(!(await textOf(eva.get(show))).includes(ask))
    assert.equal((await eva.get(ask)).status, 403)
    assert.equal((await cancelMeeting(eva, key, show)).status, 403)
    assert.equal(await stateOf(key), 'voting')

    /* After the deadline the open link holds no more, so the dialog does not speak of it. */
    await setDeadline(key, inDays(-1))
    assert.ok(!(await textOf(jakub.get(ask))).includes('Otevřený odkaz ukáže'))
  })

  it('tells every invitee but the organiser, with the dates to free (14t, 14u)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    await vote(jakub, key, ['yes', 'yes'])
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    await moveSlot(first!)

    let answer = await cancelMeeting(jakub, key)
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.get('Location'), `/m/${key}`)
    let sent = cancellations()
    assert.deepEqual(sent.map((notice) => notice.to).sort(), [EVA.email, KAREL, GUEST].sort())
    for (let notice of sent) {
      assert.deepEqual(notice.dates, [{ end: `${inDays(14)}T19:30`, start: `${inDays(14)}T18:00` }])
      assert.equal(notice.organiser.email, JAKUB.email)
      assert.match(notice.idempotencyKey, new RegExp(`^${key}:cancellation:[a-z0-9]{24}$`))
      assert.equal(notice.isGuest, notice.to === GUEST)
      assert.equal(/\/i\//.test(notice.link), notice.to === GUEST)
    }
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, CANCEL_TEXT.done)
    assertSays(page, cancellationsSentText(3))
  })

  it('shows everybody the meeting is not held, its dates and votes to read (14v)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    await cancelMeeting(jakub, key)
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)

    for (let browser of [jakub, await signedIn(EVA), await guestBrowser(key)]) {
      let page = await textOf(browser.get(show))
      assertSays(page, CANCEL_TEXT.notHeld)
      assert.doesNotMatch(page, /<p data-detail-header-facts/)
      let underTitle = page.slice(page.indexOf(CANCEL_TEXT.notHeld))
      assert.match(underTitle, /<p[^>]*>Organizuj[^<]* · [^<]*<\/p>/)
      assert.match(page, />Zrušeno</)
      assert.match(page, />Můžu</)
      assert.doesNotMatch(page, /Zrušený termín/)
      assert.doesNotMatch(page, /name="slot-|Bez hlasu: |>Připomenout<|>Vybrat<|Upravit schůzku/)
      assert.ok(!page.includes(routes.meetings.askCancel.href({ key })))
    }
    /* A guest's brand row names them. */
    assert.match(await textOf((await guestBrowser(key)).get(show)), /Host · /)
    let archive = await textOf(jakub.get(routes.archive.href()))
    let row = archive.slice(archive.indexOf(`/m/${key}"`))
    assert.match(row.slice(0, row.indexOf('</li>')), />Zrušeno<.*>\d{1,2}\. \d{1,2}\. \d{4}</)
  })

  it('names the date of a meeting whose event was deleted in the calendar', async () => {
    let jakub = await organiser()
    let key = keyOf(
      await create(jakub, { group: [], invitee: [EVA.email, GUEST], votes_visible: [] }),
    )
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    assert.equal(await stateOf(key), 'pick')

    assert.equal((await cancelMeeting(jakub, key)).status, 303)
    let dates = [{ end: `${inDays(7)}T19:30`, start: `${inDays(7)}T18:00` }]
    assert.deepEqual(
      cancellations().map((notice) => notice.dates),
      [dates, dates],
    )
    let page = await textOf(jakub.get(show))
    let day = Temporal.PlainDate.from(inDays(7))
    assertSays(page, cancelledDateText(`${longDay(day)} ${day.year}, 18:00–19:30`))
    assert.doesNotMatch(page, /<p data-detail-header-facts/)
    assert.match(page, new RegExp(CHOSEN_LABELS.moved))
    assert.doesNotMatch(page, /hlasovalo/)
    assert.match(page, /hlasy ostatních vidíte jen vy/)
    assert.doesNotMatch(page, /v kalendáři spolku/)
    let archive = await textOf(jakub.get(routes.archive.href()))
    assertSays(archive, `${longDay(day)}, 18:00–19:30`)
    assert.doesNotMatch(archive, /navržené termíny/)
  })

  it('cancels once for two tabs, and the second only says so (14r)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    let csrf = await jakub.csrfToken(routes.meetings.askCancel.href({ key }))
    let post = () => jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
    let answers = await Promise.all([post(), post()])
    assert.deepEqual(
      answers.map(({ status }) => status),
      [303, 303],
    )
    assert.equal(cancellations().length, 2)

    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    assert.equal((await post()).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, CANCEL_TEXT.already)
    assert.equal(cancellations().length, 2)
    assert.equal((await jakub.get(routes.meetings.askCancel.href({ key }))).status, 303)
  })

  it('waits for a confirmation the calendar has not settled (14r)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    testApp.calendar.setMode('unavailable')

    let answer = await cancelMeeting(jakub, key)
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, cancellingWaitsText(false))
    assertSays(html, CANCEL_TEXT.title)
    assert.equal(await stateOf(key), 'voting')
    assert.equal(cancellations().length, 0)
  })

  it('waits 5 minutes for a confirmation whose event the calendar does not have (14r)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    testApp.calendar.forget(testApp.calendar.events[0]!.asked.id)

    let answer = await cancelMeeting(jakub, key)
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), cancellingWaitsText(true))
    assert.equal(await stateOf(key), 'voting')
    assert.equal(cancellations().length, 0)
  })

  it('cancels, and forgets the pending confirmation, once its event is gone', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    let csrf = await jakub.csrfToken(routes.meetings.askCancel.href({ key }))
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)

    let answer = await jakub.post(routes.meetings.cancel.href({ key }), { _csrf: csrf })
    assert.equal(answer.status, 303)
    assert.equal(await stateOf(key), 'cancelled')
    assert.equal(cancellations().length, 1)
  })

  it('tells everybody even with no e-mail of the day left', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    await leaveEmails(key, 0)
    assert.equal((await cancelMeeting(jakub, key)).status, 303)
    assert.equal(cancellations().length, 2)
  })

  it('cancels all the same when no e-mail leaves, and keeps giving the addresses (14t)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    testApp.notices.setMode('fails')
    assert.equal((await cancelMeeting(jakub, key)).status, 303)
    assert.equal(await stateOf(key), 'cancelled')

    let show = routes.meetings.show.href({ key })
    let page = await textOf(jakub.get(show))
    assertSays(page, CANCEL_TEXT.done)
    assert.doesNotMatch(page, /E-mail o zrušení odešel/)
    let callout = page.slice(page.indexOf(plain(UNREACHED_TEXT.cancellation))).slice(0, 2000)
    assert.ok(callout.includes(EVA.email) && callout.includes(KAREL))
    let again = await textOf(jakub.get(show))
    assertSays(again, UNREACHED_TEXT.cancellation)
    assert.ok(!again.includes(plain(UNREACHED_ONCE)))
    let reported = testApp.errors.map(({ error }) => String(error)).join(' ')
    assert.ok(!reported.includes(EVA.email))
  })

  it('keeps what was typed in an edit, and says the meeting is cancelled (14n)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    await cancelMeeting(jakub, key)
    let sent = testApp.notices.outbox.length

    let answer = await saveEdit(jakub, key, drawn, {
      description: 'Rozpočet a tábor',
      slot_day: inDays(20),
      slot_time: '17:00',
    })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, notSavedText(ALREADY_CANCELLED_MESSAGE))
    /* The panel marks the archive, where the cancelled meeting is listed (`14v`). */
    assert.match(
      html,
      /<a [^>]*href="\/past"[^>]*aria-current="page"|<a [^>]*aria-current="page"[^>]*href="\/past"/,
    )
    assert.match(html, /Rozpočet a tábor/)
    assert.match(html, /17:00/)

    /* Nothing was changed, so nothing is called unsaved. */
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    assert.equal((await saveEdit(jakub, key, drawn)).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, ALREADY_CANCELLED_MESSAGE)
    assert.ok(!page.includes(plain(NOT_SAVED_MESSAGE)))
    /* An emptied text is a change with nothing to show. */
    assert.equal((await saveEdit(jakub, key, drawn, { title: '' })).status, 303)
    assertSays(await textOf(jakub.get(show)), notSavedText(ALREADY_CANCELLED_MESSAGE))
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('invites nobody to a cancelled meeting, and says why (14m)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await cancelMeeting(jakub, key)
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)
    let sent = testApp.notices.outbox.length

    assert.equal((await invite(jakub, key, { invitee: KAREL })).status, 303)
    assertSays(await textOf(jakub.get(show)), INVITE_TEXT.alreadyCancelled)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('takes no vote, reminder, extension nor confirmation after the cancellation', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let eva = await signedIn(EVA)
    let show = routes.meetings.show.href({ key })
    let slots = await slotIdsOf(eva, key)
    let ballot: Record<string, string> = { _csrf: await eva.csrfToken(show) }
    for (let id of slots) ballot[`slot-${id}`] = 'yes'
    await cancelMeeting(jakub, key)
    let sent = testApp.notices.outbox.length

    let voted = await eva.post(routes.meetings.vote.href({ key }), ballot)
    assert.equal(voted.status, 409)
    assertSays(await textOf(voted), CANCEL_TEXT.notHeld)
    assert.deepEqual(await votesOf(key), [])

    let csrf = await jakub.csrfToken(show)
    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: csrf })
    await jakub.post(routes.meetings.extend.href({ key }), { _csrf: csrf, deadline: inDays(3) })
    await confirmDate(jakub, key, slots[0]!, true, show)
    assertSays(await textOf(jakub.get(show)), CONFIRM_MESSAGES.notOpen)
    assert.equal(testApp.notices.outbox.length, sent)
    assert.equal(testApp.calendar.events.length, 0)
    assert.equal(await stateOf(key), 'cancelled')
  })

  it('opens the guest’s links for 14 days after the cancellation, then says why not', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [GUEST] }))
    let invitation = guestLinkPath(key)
    await cancelMeeting(jakub, key)
    let cancelledDaysAgo = (days: number) =>
      setMeeting(key, { cancelled_at: stamp(now().subtract({ hours: 24 * days })) })

    for (let path of [invitation, guestLinkPath(key)]) {
      await cancelledDaysAgo(13)
      let guest = testApp.browser()
      assert.equal((await guest.get(path)).status, 303)
      assertSays(await textOf(guest.get(`/m/${key}`)), CANCEL_TEXT.notHeld)

      await cancelledDaysAgo(15)
      let ended = await testApp.browser().get(path)
      assert.equal(ended.status, 410)
      assert.match(await textOf(ended), /Schůzka Redakční rada · prosinec je zrušená\./)
    }
  })
})
