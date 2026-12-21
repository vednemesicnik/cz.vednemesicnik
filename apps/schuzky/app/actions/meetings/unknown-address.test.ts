import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'
import { groupRefusedMessage, unknownAddressMessage } from './invitation-text.ts'
import {
  assertSays,
  create,
  inviteeEmails,
  keyOf,
  organiser,
  startMeetings,
  testApp,
  WEB,
} from './meeting-steps.server.ts'
import { GROUPS_UNAVAILABLE_MESSAGE } from './new-meeting-text.ts'

const CLOSED = 'vedeni@vednemesicnik.test'

describe('An address on the domain the directory does not know', () => {
  beforeEach(async () => {
    await startMeetings('unknown-address')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('is refused at the field, the same for a typing error and a closed group, and stays', async () => {
    let jakub = await organiser()
    for (let email of [CLOSED, 'eva.mal@vednemesicnik.test']) {
      let response = await create(jakub, { group: [], invitee: [EVA.email, email] })
      assert.equal(response.status, 400)
      let html = await textOf(response)
      assertSays(html, unknownAddressMessage(email))
      assert.match(html, new RegExp(`value="${email.replaceAll('.', '\\.')}"`))
    }
    assert.equal(testApp.notices.outbox.length, 0)
  })

  it('is refused in Pozvat další too', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let token = await jakub.csrfToken(routes.meetings.invite.href({ key }))
    let response = await jakub.post(routes.meetings.sendInvite.href({ key }), {
      _csrf: token,
      invitee: CLOSED,
    })
    assert.equal(response.status, 400)
    assertSays(await textOf(response), unknownAddressMessage(CLOSED))
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, EVA.email])
  })

  it('is refused also after an address the directory did not answer about', async (testContext) => {
    let jakub = await organiser()
    let { members } = testApp.directory.directory
    testContext.mock.method(testApp.directory.directory, 'members', (email: string) =>
      email === 'prvni@vednemesicnik.test'
        ? Promise.resolve({ status: 'unavailable' })
        : members(email),
    )
    let invitee = ['prvni@vednemesicnik.test', 'preklep@vednemesicnik.test']
    let response = await create(jakub, { group: [], invitee })
    assertSays(await textOf(response), unknownAddressMessage('preklep@vednemesicnik.test'))
  })

  it('is surely a group when it is listed, or when another group in it is closed', async () => {
    let jakub = await organiser()
    testApp.directory.close(WEB)
    for (let email of [WEB, 'vsichni@vednemesicnik.test']) {
      let response = await create(jakub, { group: [], invitee: [email] })
      assertSays(await textOf(response), groupRefusedMessage(email))
    }
  })

  it('is a person when its owner has signed in here', async () => {
    let lenka = { ...EVA, email: 'lenka.nova@vednemesicnik.test', name: 'Lenka Nová' }
    let jakub = await organiser()
    assert.equal((await create(jakub, { group: [], invitee: [lenka.email] })).status, 400)
    await testApp.browser().signIn(lenka)
    assert.equal((await create(jakub, { group: [], invitee: [lenka.email] })).status, 303)
  })

  it('is skipped in Pozvat další when its owner is invited already', async () => {
    let jakub = await organiser()
    testApp.directory.setMode('unavailable')
    let key = keyOf(await create(jakub, { group: [], invitee: [CLOSED] }))
    testApp.directory.setMode('answers')
    let token = await jakub.csrfToken(routes.meetings.invite.href({ key }))
    let response = await jakub.post(routes.meetings.sendInvite.href({ key }), {
      _csrf: token,
      invitee: [CLOSED, EVA.email],
    })
    assert.equal(response.status, 303)
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, CLOSED, EVA.email])
  })

  it('is a group without the directory when it is listed', async () => {
    let jakub = await organiser()
    testApp.directory.setMode('unavailable')
    let response = await create(jakub, { group: [], invitee: [WEB] })
    assert.equal(response.status, 400)
    assertSays(await textOf(response), GROUPS_UNAVAILABLE_MESSAGE)
  })

  it('is taken as typed while the directory does not answer', async () => {
    let jakub = await organiser()
    testApp.directory.setMode('unavailable')
    assert.equal((await create(jakub, { group: [], invitee: [CLOSED] })).status, 303)
  })
})
