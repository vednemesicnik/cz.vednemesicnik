import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { MESSAGES } from '../../domain/meeting-form.ts'
import { BEGUN_LABEL } from '../../domain/public/estimate-words.ts'
import { MISSING_CHOICE_MESSAGE } from '../../domain/votes.ts'
import { routes } from '../../routes.ts'
import { EVA, MARIE, textOf } from '../../test-app.server.ts'
import { CONFIRM_MESSAGES } from './confirm-text.ts'
import {
  ALREADY_CONFIRMED_MESSAGE,
  changesCapText,
  changesSentText,
  confirmedMeanwhileText,
  confirmingText,
  locksChangedText,
  NOT_SAVED_MESSAGE,
  notSavedText,
  VOTING_ENDED_MESSAGE,
  VOTING_ENDED_REASON,
  VOTING_OVER_MESSAGE,
} from './edit-text.ts'
import { invitingWaitsText } from './invitation-text.ts'
import {
  assertSays,
  confirmDate,
  create,
  drawnFields,
  endEvent,
  eventRowOf,
  GUEST,
  guestBrowser,
  guestVote,
  inDays,
  invite,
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
  setState,
  signedIn,
  slotIdsOf,
  startMeetings,
  stateOf,
  testApp,
  vote,
  votesOf,
  yesterday,
} from './meeting-steps.server.ts'
import { sharedPathOf } from './open-link-steps.server.ts'
import { UNREACHED_TEXT } from './unreached-text.ts'

describe('Editing a meeting while it votes (14f–14h, 14n)', () => {
  beforeEach(async () => {
    await startMeetings('edit')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('opens to the organiser alone, and only while the meeting votes', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let edit = routes.meetings.edit.href({ key })
    let inviting = routes.meetings.invite.href({ key })
    let show = routes.meetings.show.href({ key })

    let page = await textOf(jakub.get(show))
    assert.ok(page.includes(`href="${edit}"`) && page.includes(`href="${inviting}"`))
    let eva = await signedIn(EVA)
    let evaPage = await textOf(eva.get(show))
    assert.ok(!evaPage.includes(edit) && !evaPage.includes(inviting))
    for (let browser of [eva, await guestBrowser(key), await signedIn(MARIE)]) {
      let csrf = await browser.csrfToken(show)
      for (let href of [edit, inviting]) {
        assert.equal((await browser.get(href)).status, 403)
        assert.equal((await browser.post(href, { _csrf: csrf, title: 'Jiná' })).status, 403)
      }
    }
    assert.equal((await testApp.browser().get(edit)).status, 303)
    /* Brought back after a save, the form is drawn anew. */
    assert.match(await textOf(jakub.get(edit)), /fresh-on-return/)

    await setState(key, 'pick')
    for (let href of [edit, inviting]) {
      assert.equal((await jakub.get(href)).headers.get('Location'), show)
    }
  })

  it('changes everything before the first vote and writes to nobody', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let sent = testApp.notices.outbox.length
    let drawn = await openEdit(jakub, key)
    assert.deepEqual(drawn['slot_time'], ['18:00', '18:00'])

    let saved = await saveEdit(jakub, key, drawn, {
      duration: '60',
      place: 'Kavárna',
      slot_day: [inDays(8), inDays(15)],
      slot_time: ['19:00', '17:00'],
      title: 'Porada redakce',
    })
    assert.equal(saved.headers.get('Location'), `/m/${key}`)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, 'Schůzka je uložená.')
    assert.match(page, /<h1[^>]*>Porada redakce<\/h1>/)
    assert.match(page, /19:00–20:00/)
    assert.doesNotMatch(page, /E-mail o změně termínů odešel/)
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('tells who had voted what they had voted at a removed date, the organiser never', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    await vote(jakub, key, ['yes', 'yes'])
    let eva = await signedIn(EVA)
    await vote(eva, key, ['no', 'maybe'])
    let guest = await guestBrowser(key)
    await guestVote(guest, key, ['yes', 'no'], 'Ondra Černý')
    let [first, second] = await slotIdsOf(eva, key)
    let sent = testApp.notices.outbox.length

    let html = await textOf(jakub.get(routes.meetings.edit.href({ key })))
    assert.match(html, /Hlasovalo 3 z 4\./)
    assert.match(html, /Po uložení se termín odebere\. Smažou se 3 hlasy\./)
    let drawn = await openEdit(jakub, key)
    assert.equal(drawn['duration'], undefined)

    /* A text alone sends nothing. */
    await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(testApp.notices.outbox.length, sent)

    await saveEdit(jakub, key, await openEdit(jakub, key), {
      /* A length forged past the lock changes nothing. */
      duration: '30',
      remove_slot: `${inDays(7)}T18:00`,
      slot_day: inDays(20),
      slot_time: '17:00',
    })
    let changes = testApp.notices.outbox.slice(sent)
    assert.deepEqual(
      changes.map((notice) => [
        notice.kind,
        notice.to,
        notice.kind === 'dates-changed' ? notice.added : null,
        notice.kind === 'dates-changed' ? notice.removed : null,
      ]),
      [
        [EVA.email, 'no'],
        [GUEST, 'yes'],
      ].map(([to, value]) => [
        'dates-changed',
        to,
        [`${inDays(20)}T17:00`],
        [{ start: `${inDays(7)}T18:00`, vote: value }],
      ]),
    )
    /* The guest's e-mail opens the meeting; a member's is its address. */
    let guestChange = changes.find((notice) => notice.to === GUEST)
    assert.match(guestChange?.link ?? '', new RegExp(`/m/${key}/i/`))
    let again = testApp.browser()
    assert.equal((await again.get(new URL(guestChange!.link).pathname)).status, 303)
    assert.ok(changes[0]?.link.endsWith(`/m/${key}`))

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, changesSentText(2))
    assert.match(page, /18:00–19:30/)
    assert.ok((await votesOf(key)).every((row) => row.startsAt === `${inDays(14)}T18:00`))

    /* A page left open with the removed date votes on what is left, never on what is gone. */
    let csrf = await eva.csrfToken(routes.meetings.show.href({ key }))
    let stale = await eva.post(routes.meetings.vote.href({ key }), {
      _csrf: csrf,
      [`slot-${first}`]: 'yes',
      [`slot-${second}`]: 'yes',
    })
    assert.equal(stale.status, 400)
    assertSays(await textOf(stale), MISSING_CHOICE_MESSAGE)

    /* Nor can it be confirmed. */
    let gone = await jakub.get(routes.meetings.askConfirm.href({ key, slot: String(first) }))
    assert.equal(gone.status, 303)
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      CONFIRM_MESSAGES.removed,
    )
  })

  it('says which proposed date has begun, before and after the first vote', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    await moveSlot(first!)
    let edit = routes.meetings.edit.href({ key })
    /* The form as it is drawn, without the props its islands hydrate from. */
    let drawn = async () => {
      let html = await textOf(jakub.get(edit))
      let form = html.slice(html.indexOf(`action="${routes.meetings.saveEdit.href({ key })}"`))
      return form.slice(0, form.indexOf('</form>'))
    }
    assert.ok((await drawn()).includes(`>${plain(BEGUN_LABEL)}<`))
    /* A begun date stays through a save that does not touch it. */
    assert.equal((await saveEdit(jakub, key, await openEdit(jakub, key))).status, 303)
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    assert.ok((await drawn()).includes(`${plain(BEGUN_LABEL)} · 1 Můžu`))
  })

  it('focuses the field of the date it refuses, before the first vote and after it', async () => {
    let jakub = await organiser()
    for (let isVoted of [false, true]) {
      let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
      if (isVoted) await vote(await signedIn(EVA), key, ['yes', 'no'])
      let refused = await saveEdit(jakub, key, await openEdit(jakub, key), {
        slot_day: [inDays(20), inDays(21)],
        slot_time: ['17:00', ''],
      })
      assert.equal(refused.status, 400)
      let html = await textOf(refused)
      assert.equal(html.match(/autofocus/g)?.length, 1)
      assert.match(html, /<input(?=[^>]*id="slot-time-1")[^>]*autofocus/)
    }
  })

  it('draws the form again over the locks the first vote brought, and saves nothing', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    await vote(await signedIn(EVA), key, ['yes', 'no'])

    let answer = await saveEdit(jakub, key, drawn, {
      duration: '60',
      slot_time: ['19:00', '18:00'],
      title: 'Porada redakce',
    })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, locksChangedText('first-vote', { hasRemoved: false, hasRewritten: true }))
    let again = drawnFields(html, routes.meetings.saveEdit.href({ key }))
    assert.deepEqual(again['title'], ['Porada redakce'])
    assert.deepEqual([again['slot_day']?.[0], again['slot_time']?.[0]], [inDays(7), '19:00'])
    assert.equal(again['duration'], undefined)
    assert.equal((await votesOf(key)).length, 2)
    assert.doesNotMatch(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Porada redakce/,
    )

    /* Sent again as it came back, it adds the new time beside the date somebody voted on. */
    assert.equal((await saveEdit(jakub, key, again)).status, 303)
    assert.equal((await slotIdsOf(jakub, key)).length, 3)
  })

  it('saves only what the organiser changed over what another tab saved meanwhile', async () => {
    let jakub = await organiser()
    for (let isRefusedFirst of [false, true]) {
      let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
      let form = await openEdit(jakub, key)
      let other = { duration: '60', place: 'Kavárna' }
      assert.equal((await saveEdit(jakub, key, await openEdit(jakub, key), other)).status, 303)

      let removing = { slot_day: inDays(7), slot_time: '18:00' }
      if (isRefusedFirst) {
        let refused = await saveEdit(jakub, key, form, { ...removing, title: ' ' })
        assert.equal(refused.status, 400)
        form = drawnFields(await textOf(refused), routes.meetings.saveEdit.href({ key }))
        assert.deepEqual(
          [form['duration'], form['place'], form['slot_day']],
          [['60'], ['Kavárna'], [inDays(7)]],
        )
      }
      let saved = await saveEdit(jakub, key, form, { ...removing, title: 'Porada redakce' })
      assert.equal(saved.status, 303)
      let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
      assertSays(page, 'Schůzka je uložená.')
      assert.match(page, /<h1[^>]*>Porada redakce<\/h1>/)
      assert.match(page, /18:00–19:00/)
      assert.match(page, /Kavárna/)
      assert.equal((await slotIdsOf(jakub, key)).length, 1)
    }
  })

  it('leaves the votes hidden in another tab hidden, and saves the dates marked for removal', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    let drawn = await openEdit(jakub, key)
    let hiding = { ...(await openEdit(jakub, key)), votes_visible: [] }
    assert.equal((await saveEdit(jakub, key, hiding)).status, 303)

    assert.equal(
      (await saveEdit(jakub, key, drawn, { remove_slot: `${inDays(7)}T18:00` })).status,
      303,
    )
    assert.equal((await slotIdsOf(jakub, key)).length, 1)
    assert.equal((await openEdit(jakub, key))['votes_visible'], undefined)
  })

  it('does not show votes hidden while somebody sent one, and keeps the rest typed', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email], votes_visible: [] }))
    let drawn = await openEdit(jakub, key)
    await vote(await signedIn(EVA), key, ['yes', 'no'])

    let showing = { place: 'Kavárna', votes_visible: 'on' }
    let answer = await saveEdit(jakub, key, drawn, showing)
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, locksChangedText('votes-hidden', { hasRemoved: false, hasRewritten: false }))
    let again = drawnFields(html, routes.meetings.saveEdit.href({ key }))
    assert.deepEqual([again['place'], again['votes_visible']], [['Kavárna'], undefined])
    assert.equal((await saveEdit(jakub, key, again)).status, 303)
  })

  it('gives the errors at their fields and keeps what was typed', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let answer = await saveEdit(jakub, key, await openEdit(jakub, key), {
      deadline: inDays(9),
      description: 'Uzávěrka zimního čísla.',
      title: '',
    })
    assert.equal(answer.status, 400)
    let html = await textOf(answer)
    assertSays(html, MESSAGES.titleMissing)
    assert.match(html, /Uzávěrka zimního čísla\./)
  })

  it('brings the form back when voting ended and can be extended (14g)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    await setDeadline(key, inDays(-1))
    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, VOTING_ENDED_MESSAGE)
    assert.deepEqual(drawnFields(html, routes.meetings.saveEdit.href({ key }))['title'], [
      'Porada redakce',
    ])
    /* An emptied text is a change to keep the form for. */
    assert.equal((await saveEdit(jakub, key, drawn, { title: ' ' })).status, 409)

    /* Untouched, the form has nothing to keep. */
    let untouched = await saveEdit(jakub, key, drawn)
    let show = routes.meetings.show.href({ key })
    assert.deepEqual([untouched.status, untouched.headers.get('Location')], [303, show])
    let page = await textOf(jakub.get(show))
    assertSays(page, VOTING_ENDED_REASON)
    assert.ok(!page.includes(plain(NOT_SAVED_MESSAGE)))
  })

  it('names the way out of the form by where it leads', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let html = await textOf(jakub.get(routes.meetings.edit.href({ key })))
    assert.match(html, new RegExp(`href="/m/${key}"[^>]*>(<[^>]+>)*Zpět na schůzku<`))
    assert.doesNotMatch(html, />Zrušit</)
  })

  it('shows what was typed as text once the date is confirmed, or only says so (14n)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    await confirmDate(jakub, key, first!)
    await jakub.get(routes.meetings.show.href({ key }))

    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    let html = await textOf(answer)
    assertSays(html, confirmedMeanwhileText(true))
    assert.match(html, /<dt>Název<\/dt><dd>Porada redakce<\/dd>/)
    assert.doesNotMatch(html, /Uložit schůzku/)

    let show = routes.meetings.show.href({ key })
    assert.equal((await saveEdit(jakub, key, drawn)).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, ALREADY_CONFIRMED_MESSAGE)
    assert.ok(!page.includes(plain(NOT_SAVED_MESSAGE)))
    /* The deadline has no place in a confirmed meeting, and is a change all the same. */
    for (let [field, value] of [
      ['deadline', inDays(1)],
      ['title', ' '],
    ] as const) {
      assert.equal((await saveEdit(jakub, key, drawn, { [field]: value })).status, 303)
      assertSays(await textOf(jakub.get(show)), notSavedText(ALREADY_CONFIRMED_MESSAGE))
    }

    /* Once the event is over the menu has no _Upravit schůzku_, so nothing points there. */
    await endEvent(key)
    let late = await textOf(saveEdit(jakub, key, drawn, { title: 'Porada redakce' }))
    assertSays(late, confirmedMeanwhileText(false))
    assert.doesNotMatch(late, /v nabídce/)
  })

  it('calls nothing unsaved over an untouched form once voting cannot be extended (14n)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    for (let [index, id] of (await slotIdsOf(jakub, key)).entries()) {
      await moveSlot(id, yesterday(`1${index}:00`))
    }
    let drawn = await openEdit(jakub, key)
    /* Another tab has renamed the meeting since: not a change of this form. */
    await setMeeting(key, { title: 'Porada redakce' })
    await setDeadline(key, inDays(-1))
    let show = routes.meetings.show.href({ key })
    await jakub.get(show)

    assert.equal((await saveEdit(jakub, key, drawn)).status, 303)
    let page = await textOf(jakub.get(show))
    assertSays(page, VOTING_OVER_MESSAGE)
    assert.ok(!page.includes(plain(NOT_SAVED_MESSAGE)))
    assert.equal((await saveEdit(jakub, key, drawn, { votes_visible: [] })).status, 303)
    assertSays(await textOf(jakub.get(show)), notSavedText(VOTING_OVER_MESSAGE))
  })

  it('waits for a confirmation the calendar has not settled', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    testApp.calendar.setMode('unavailable')
    let sent = testApp.notices.outbox.length

    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), confirmingText(false, true))
    let untouched = await saveEdit(jakub, key, drawn)
    assert.equal(untouched.status, 409)
    let unchanged = await textOf(untouched)
    assertSays(unchanged, confirmingText(false, false))
    assert.ok(!unchanged.includes(plain(NOT_SAVED_MESSAGE)))
    let inviting = await invite(jakub, key, { invitee: KAREL })
    assert.equal(inviting.status, 409)
    let html = await textOf(inviting)
    assertSays(html, invitingWaitsText(false))
    assert.match(html, /name="invitee" type="hidden" value="karel\.cerny@vednemesicnik\.test"/)
    assert.equal(testApp.notices.outbox.length, sent)
  })

  it('saves nothing once the calendar says the pending confirmation made its event', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)

    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), confirmedMeanwhileText(true))
    assert.equal(await stateOf(key), 'confirmed')
    assert.doesNotMatch(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Porada redakce/,
    )
  })

  it('says the date is confirmed, not to extend voting, when voting ended meanwhile', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    await setDeadline(key, inDays(-1))

    let answer = await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })
    assert.equal(answer.status, 409)
    assertSays(await textOf(answer), confirmedMeanwhileText(true))
    assert.equal(await stateOf(key), 'confirmed')
  })

  it('saves, and forgets the pending confirmation, once its event is gone', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let drawn = await openEdit(jakub, key)
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    testApp.calendar.remove(testApp.calendar.events[0]!.asked.id)

    assert.equal((await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })).status, 303)
    assert.equal(await stateOf(key), 'voting')
    assert.equal(await eventRowOf(key), undefined)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /<h1[^>]*>Porada redakce<\/h1>/)
  })

  it('saves no date the day’s e-mails do not reach, and says how to save the rest', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    await leaveEmails(key, 0)
    let drawn = await openEdit(jakub, key)
    let added = { slot_day: inDays(20), slot_time: '17:00', title: 'Porada redakce' }
    let answer = await saveEdit(jakub, key, drawn, added)
    assert.equal(answer.status, 429)
    assertSays(
      await textOf(answer),
      changesCapText({
        hasAdded: true,
        hasRemoved: false,
        recipients: 1,
        remaining: 0,
        tomorrow: 'runs',
      }),
    )
    assert.equal((await slotIdsOf(jakub, key)).length, 2)
    assert.equal((await saveEdit(jakub, key, drawn, { title: 'Porada redakce' })).status, 303)
  })

  it('gives the organiser once the addresses an e-mail may not have reached', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    await vote(await signedIn(EVA), key, ['yes', 'no'])
    let drawn = await openEdit(jakub, key)
    testApp.notices.setMode('fails')
    await saveEdit(jakub, key, drawn, { slot_day: inDays(20), slot_time: '17:00' })

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, 'Schůzka je uložená.')
    assertSays(page, UNREACHED_TEXT['dates-changed'])
    let callout = page.slice(page.indexOf(plain(UNREACHED_TEXT['dates-changed'])))
    assert.ok(callout.slice(0, 2000).includes(EVA.email))
    assert.ok(!callout.slice(0, 2000).includes(KAREL))
    let reported = testApp.errors.map(({ error }) => String(error)).join(' ')
    assert.ok(!reported.includes(EVA.email))
    assert.ok(
      !(await textOf(jakub.get(routes.meetings.show.href({ key })))).includes(
        plain(UNREACHED_TEXT['dates-changed']),
      ),
    )
  })

  it('answers 403 to an invitee removed while their page was open', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [KAREL], open_link: 'on' }))
    let eva = await signedIn(EVA)
    await eva.get(await sharedPathOf(jakub, key))
    let show = routes.meetings.show.href({ key })
    let [first, second] = await slotIdsOf(eva, key)
    let csrf = await eva.csrfToken(show)
    let remove = /href="(\/m\/[^"]+\/invitees\/[a-z0-9]+\/remove)"/.exec(
      await textOf(jakub.get(show)),
    )?.[1]
    await jakub.post(remove!, { _csrf: await jakub.csrfToken(show) })

    let refused = await eva.post(routes.meetings.vote.href({ key }), {
      _csrf: csrf,
      [`slot-${first}`]: 'yes',
      [`slot-${second}`]: 'yes',
    })
    assert.equal(refused.status, 403)
    assert.deepEqual(await votesOf(key), [])
  })
})
