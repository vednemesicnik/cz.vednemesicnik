import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { openDatabase } from '../../data/database.server.ts'
import { routes } from '../../routes.ts'
import { EVA, JAKUB, textOf } from '../../test-app.server.ts'
import {
  create,
  GUEST,
  inviteeEmails,
  keyOf,
  organiser,
  setState,
  signedIn,
  startMeetings,
  testApp,
} from './meeting-steps.server.ts'
import { sharedPathOf } from './open-link-steps.server.ts'

describe('The open link (17a, 17b, 17g)', () => {
  beforeEach(async () => {
    await startMeetings('open-link')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('removes who came through the link from ⋯ (17h), never an invitation’s row nor after voting', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [GUEST], open_link: 'on' }))
    let eva = await signedIn(EVA)
    await eva.get(await sharedPathOf(jakub, key))
    let opened = openDatabase(testApp.databaseFile)
    let ids: Record<string, string>
    try {
      let found = await opened.database.exec(
        sql`SELECT id, email FROM invitees WHERE meeting_key = ${key}`,
      )
      ids = Object.fromEntries(
        (found.rows ?? []).map((row) => [String(row['email']), String(row['id'])]),
      )
    } finally {
      await opened.close()
    }
    let askEva = routes.meetings.askRemoveInvitee.href({ id: ids[EVA.email]!, key })
    let removeEva = routes.meetings.removeInvitee.href({ id: ids[EVA.email]!, key })

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.ok(page.includes(askEva))
    assert.ok(!page.includes(routes.meetings.askRemoveInvitee.href({ id: ids[GUEST]!, key })))
    assert.equal((await eva.get(askEva)).status, 403)
    let guestAsk = await jakub.get(routes.meetings.askRemoveInvitee.href({ id: ids[GUEST]!, key }))
    assert.equal(guestAsk.headers.get('Location'), `/m/${key}`)

    let dialog = await textOf(jakub.get(askEva))
    assert.match(dialog, /Odebrat z pozvaných\?/)
    assert.ok(dialog.includes(EVA.email))
    let csrf = /name="_csrf" type="hidden" value="([^"]+)"/.exec(dialog)?.[1] ?? ''

    await setState(key, 'pick')
    await jakub.post(removeEva, { _csrf: csrf })
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST, EVA.email])

    await setState(key, 'voting')
    await jakub.post(removeEva, { _csrf: csrf })
    assert.deepEqual(await inviteeEmails(key), [JAKUB.email, GUEST])
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      new RegExp(`Odebráno z pozvaných: ${EVA.name}\\.`),
    )
  })
})
