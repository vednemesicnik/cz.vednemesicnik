import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { slots } from '../../data/schema.generated.ts'
import { MESSAGES } from '../../domain/meeting-form.ts'
import { FULL_MESSAGE, tooManyText } from '../../domain/public/invitees.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'
import {
  INVITE_TEXT,
  inviteCapText,
  inviteSpentText,
  partlyInvitedMessage,
  REMIND_UNREACHED,
  sentMessage,
  skippedText,
} from './invitation-text.ts'
import {
  assertSays,
  confirmDate,
  create,
  GUEST,
  inDays,
  invite,
  inviteeEmails,
  KAREL,
  keyOf,
  leaveEmails,
  members,
  onDatabase,
  openEdit,
  organiser,
  RADA,
  saveEdit,
  setDeadline,
  signedIn,
  slotIdsOf,
  startMeetings,
  testApp,
  WEB,
  yesterday,
} from './meeting-steps.server.ts'

function addressOf(name: string): string {
  return `${name}@external.test`
}

describe('Inviting more people while it votes (14l, 14m)', () => {
  beforeEach(async () => {
    await startMeetings('invite')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('invites a group and people, and only those the meeting does not have', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    testApp.directory.setMembers(WEB, [KAREL, 'lenka.mala@vednemesicnik.test', JAKUB.email])
    let sent = testApp.notices.outbox.length

    let html = await textOf(jakub.get(routes.meetings.invite.href({ key })))
    assert.match(html, /<h1[^>]*>Pozvat další<\/h1>/)
    assertSays(html, INVITE_TEXT.note)
    let answer = await invite(jakub, key, { group: WEB, invitee: [EVA.email, GUEST] })
    assert.equal(answer.headers.get('Location'), `/m/${key}`)

    let invitations = testApp.notices.outbox.slice(sent)
    assert.deepEqual(invitations.map((notice) => [notice.kind, notice.to]).sort(), [
      ['invitation', 'lenka.mala@vednemesicnik.test'],
      ['invitation', GUEST],
    ])
    assert.match(invitations.find((each) => each.to === GUEST)?.link ?? '', /\/i\//)
    assert.equal((await inviteeEmails(key)).length, 5)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, sentMessage(2))
    assertSays(page, skippedText(3))

    /* Everybody is invited by now: nothing leaves, and nothing is wrong. */
    await invite(jakub, key, { group: WEB, invitee: [GUEST] })
    assert.equal(testApp.notices.outbox.length, sent + 2)
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      INVITE_TEXT.everybodyInvited,
    )
  })

  it('lets nobody who may no longer create meetings invite, and still lets them edit', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    testApp.membership.setMembers('vybor@vednemesicnik.test', [])
    let later = await signedIn(JAKUB)
    let page = await textOf(later.get(routes.meetings.show.href({ key })))
    assert.match(page, /Upravit schůzku/)
    assert.doesNotMatch(page, /Pozvat další/)
    assert.equal((await later.get(routes.meetings.invite.href({ key }))).status, 403)
    assert.equal((await invite(later, key, { invitee: KAREL })).status, 403)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])

    let drawn = await openEdit(later, key)
    assert.equal((await saveEdit(later, key, drawn, { title: 'Porada redakce' })).status, 303)
  })

  it('refuses an empty selection, a wrong address and a group off the list, the rest kept', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let empty = await invite(jakub, key, {})
    assert.equal(empty.status, 400)
    assertSays(await textOf(empty), INVITE_TEXT.nobodyChosen)

    let wrong = await invite(jakub, key, { invitee: KAREL, invitees_typed: 'ondra' })
    assert.equal(wrong.status, 400)
    let html = await textOf(wrong)
    assertSays(html, MESSAGES.invalidAddress('ondra'))
    assert.match(html, /value="karel\.cerny@vednemesicnik\.test"/)

    let group = await invite(jakub, key, { group: 'sefredakce@vednemesicnik.test' })
    assert.equal(group.status, 400)
    assert.match(await textOf(group), /Tuto skupinu nelze pozvat\./)

    testApp.directory.setMode('unavailable')
    let down = await invite(jakub, key, { group: WEB })
    assert.equal(down.status, 400)
    assertSays(await textOf(down), INVITE_TEXT.groupUnavailable)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
  })

  it('refuses groups without a member at the field, unless somebody else is chosen', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let sent = testApp.notices.outbox.length
    testApp.directory.setMembers(WEB, [])
    let one = await invite(jakub, key, { group: WEB })
    assert.equal(one.status, 400)
    let html = await textOf(one)
    assertSays(html, 'Vyberte člověka nebo jinou skupinu. Vybraná skupina je prázdná.')
    assert.match(html, /name="group" type="hidden" value="web@vednemesicnik\.test"/)

    testApp.directory.setMembers(RADA, [])
    let two = await invite(jakub, key, { group: [WEB, RADA] })
    assertSays(
      await textOf(two),
      'Vyberte člověka nebo jinou skupinu. Vybrané skupiny jsou prázdné.',
    )
    assert.equal(testApp.notices.outbox.length, sent)

    await invite(jakub, key, { group: WEB, invitee: EVA.email })
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      INVITE_TEXT.everybodyInvited,
    )
    await invite(jakub, key, { group: WEB, invitee: KAREL })
    assert.equal(testApp.notices.outbox.length, sent + 1)
  })

  it('keeps to sixty, a group never in part, and a full meeting has no form', async () => {
    let jakub = await organiser()
    testApp.directory.setMembers(WEB, members(56))
    let key = keyOf(await create(jakub, { group: WEB, invitee: [] }))
    testApp.directory.setMembers(RADA, [...members(56), ...['a', 'b', 'c', 'd'].map(addressOf)])
    let tooMany = await invite(jakub, key, { group: RADA })
    assert.equal(tooMany.status, 400)
    assertSays(await textOf(tooMany), tooManyText(57, true))
    assert.equal((await inviteeEmails(key)).length, 57)

    /* People alone are counted before the directory is asked about any of them. */
    let people = await invite(jakub, key, { invitee: ['a', 'b', 'c', 'd'].map(addressOf) })
    assertSays(await textOf(people), tooManyText(57, false))

    await invite(jakub, key, { invitee: ['a', 'b', 'c'].map(addressOf) })
    assert.equal((await inviteeEmails(key)).length, 60)
    await jakub.get(routes.meetings.show.href({ key }))
    let full = await textOf(jakub.get(routes.meetings.invite.href({ key })))
    assertSays(full, FULL_MESSAGE)
    assert.ok(!full.includes(`action="${routes.meetings.sendInvite.href({ key })}"`))
  })

  it('sends nothing past the day’s e-mails and says so in place of the form once none is left', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await leaveEmails(key, 1)
    let capped = await invite(jakub, key, { invitee: [KAREL, GUEST] })
    assert.equal(capped.status, 429)
    assertSays(await textOf(capped), inviteCapText(2, 1, 'runs'))
    assert.equal((await inviteeEmails(key)).length, 2)

    assert.equal((await invite(jakub, key, { invitee: KAREL })).status, 303)
    await jakub.get(routes.meetings.show.href({ key }))
    let spent = await textOf(jakub.get(routes.meetings.invite.href({ key })))
    assertSays(spent, inviteSpentText('runs', false))
    assert.doesNotMatch(spent, /Žádná pozvánka neodešla/)
    let after = await invite(jakub, key, { invitee: GUEST })
    assert.equal(after.status, 429)
    assertSays(await textOf(after), inviteSpentText('runs', true))
  })

  it('keeps the selection while voting can be extended, and only says so once it cannot', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await setDeadline(key, inDays(-1))
    let ended = await invite(jakub, key, { invitee: KAREL })
    assert.equal(ended.status, 409)
    let html = await textOf(ended)
    assertSays(html, INVITE_TEXT.votingEnded)
    assert.match(html, /value="karel\.cerny@vednemesicnik\.test"/)

    /* Every date has passed: nothing is left to extend voting to. */
    await onDatabase(async (database) => {
      await database.deleteMany(slots, {
        where: { meeting_key: key, starts_at: `${inDays(14)}T18:00` },
      })
      await database.updateMany(slots, { starts_at: yesterday() }, { where: { meeting_key: key } })
    })
    assert.equal((await invite(jakub, key, { invitee: KAREL })).status, 303)
    assertSays(await textOf(jakub.get(routes.meetings.show.href({ key }))), INVITE_TEXT.votingOver)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
  })

  it('invites nobody once voting ended and the pending confirmation made its event', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    testApp.calendar.setMode('loses')
    await confirmDate(jakub, key, first!)
    await setDeadline(key, inDays(-1))

    assert.equal((await invite(jakub, key, { invitee: KAREL })).status, 303)
    assertSays(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      INVITE_TEXT.alreadyConfirmed,
    )
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
  })

  it('invites all the same when no send is confirmed, and points to Připomenout', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    testApp.notices.setMode('fails')
    await invite(jakub, key, { invitee: [KAREL, GUEST] })
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assertSays(page, partlyInvitedMessage(0, 2))
    assertSays(page, REMIND_UNREACHED)
    assert.match(page, />Připomenout</)
    assert.equal((await inviteeEmails(key)).length, 4)
  })
})
