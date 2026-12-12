import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { EVA, textOf } from '../../test-app.server.ts'
import {
  assertSays,
  create,
  GUEST,
  KAREL,
  keyOf,
  organiser,
  signedIn,
  startMeetings,
  testApp,
  vote,
} from './meeting-steps.server.ts'
import { partlyRemindedMessage } from './reminder-text.ts'

describe('Voting (13a, 13d, 13e, 13f)', () => {
  beforeEach(async () => {
    await startMeetings('voting')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('reminds who has not voted, the organiser never, and once in 24 hours (14a)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    let eva = await signedIn(EVA)
    await vote(eva, key, ['yes', 'no'])
    let invitations = testApp.notices.outbox.length

    let csrf = await jakub.csrfToken(routes.meetings.show.href({ key }))
    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: csrf })
    let reminders = testApp.notices.outbox.slice(invitations)
    assert.deepEqual(
      reminders.map((notice) => [notice.kind, notice.to]),
      [
        ['reminder', KAREL],
        ['reminder', GUEST],
      ],
    )
    let guestReminder = reminders.find((notice) => notice.to === GUEST)
    assert.match(guestReminder?.link ?? '', new RegExp(`/m/${key}/i/`))
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Připomínka hlasování odešla 2 lidem\./,
    )

    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: csrf })
    assert.equal(testApp.notices.outbox.length, invitations + 2)
    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    /* The toast after the refused second send, and the sentence in place of the button (14j). */
    assert.match(page, /Připomínka už odešla \d+\. \d+\. \d{4}/)
    assert.match(page, /Připomínka odešla \d+\. \d+\. \d{4}/)
    assert.doesNotMatch(page, />Připomenout</)
    assert.equal(
      (await eva.post(routes.meetings.remind.href({ key }), { _csrf: csrf })).status,
      403,
    )
  })

  it('says a reminder is not confirmed, never that it did not leave (14j)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL] }))
    let show = routes.meetings.show.href({ key })
    let csrf = await jakub.csrfToken(show)
    testApp.notices.setMode('fails')
    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: csrf })
    let page = await textOf(jakub.get(show))
    assertSays(page, partlyRemindedMessage(0, 2))
    assert.doesNotMatch(page, /nepodařilo odeslat/)
    assert.match(page, />Připomenout</)
  })
})

describe('the words of saving (pstomi96)', () => {
  let plain = (text: string) => text.replaceAll('\u00a0', ' ')

  it('says which reminders nothing confirmed, then which left', () => {
    assert.equal(
      plain(partlyRemindedMessage(2, 2)),
      'U 2 připomínek se nepodařilo potvrdit odeslání. Připomínka hlasování odešla 2 lidem.',
    )
    assert.equal(
      plain(partlyRemindedMessage(1, 1)),
      'U 1 připomínky se nepodařilo potvrdit odeslání. Připomínka hlasování odešla jednomu člověku.',
    )
    assert.equal(
      plain(partlyRemindedMessage(0, 3)),
      'Zkuste připomenout později. Odeslání žádné z připomínek se nepodařilo potvrdit.',
    )
    assert.equal(
      plain(partlyRemindedMessage(0, 1)),
      'Zkuste připomenout později. Odeslání připomínky se nepodařilo potvrdit.',
    )
  })
})
