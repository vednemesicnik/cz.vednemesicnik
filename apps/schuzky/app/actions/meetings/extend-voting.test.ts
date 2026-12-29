import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { EVA, textOf } from '../../test-app.server.ts'
import {
  create,
  GUEST,
  guestBrowser,
  inDays,
  KAREL,
  keyOf,
  organiser,
  setDeadline,
  signedIn,
  slotIdsOf,
  startMeetings,
  testApp,
  vote,
} from './meeting-steps.server.ts'

describe('The organiser’s results (14a, 14b, 14i, 13g)', () => {
  beforeEach(async () => {
    await startMeetings('results')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('closes voting the day after the deadline, and an extension opens it again', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    let eva = await signedIn(EVA)
    await vote(eva, key, ['yes', 'maybe'])
    let slots = await slotIdsOf(eva, key)
    await setDeadline(key, inDays(-1))

    let ballot: Record<string, string> = {
      _csrf: await eva.csrfToken(routes.meetings.show.href({ key })),
    }
    for (let id of slots) ballot[`slot-${id}`] = 'no'
    assert.equal((await eva.post(routes.meetings.vote.href({ key }), ballot)).status, 409)
    let evaPage = await textOf(eva.get(routes.meetings.show.href({ key })))
    assert.match(evaPage, /Hlasování skončilo/)
    assert.match(evaPage, /Hlas už nejde změnit\. Termín vybírá organizátor\./)
    assert.doesNotMatch(evaPage, /name="slot-/)
    let guest = await guestBrowser(key)
    assert.match(
      await textOf(guest.get(routes.meetings.show.href({ key }))),
      /Váš hlas: neodeslán[\s\S]*Hlasovat už nejde\. Termín vybírá organizátor\./,
    )

    let page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Vyberte termín/)
    assert.match(page, /Prodloužit hlasování…/)
    assert.match(page, /Bez hlasu: /)
    assert.doesNotMatch(page, />Připomenout</)
    assert.doesNotMatch(page, />Hlasovat</)

    let ask = routes.meetings.askExtend.href({ key })
    let dialog = await textOf(jakub.get(ask))
    assert.match(dialog, /O prodloužení se e-mail neposílá\./)
    assert.match(dialog, /Nejpozději [^<]*, den před nejbližším nadcházejícím termínem\./)

    let csrf = await jakub.csrfToken(routes.meetings.show.href({ key }))
    let extend = routes.meetings.extend.href({ key })
    let empty = await jakub.post(extend, { _csrf: csrf, deadline: '' })
    assert.equal(empty.status, 400)
    assert.match(await textOf(empty), /Zvolte poslední den hlasování\./)
    let late = await jakub.post(extend, { _csrf: csrf, deadline: inDays(7) })
    assert.equal(late.status, 400)
    assert.match(await textOf(late), /před nejbližším nadcházejícím termínem/)

    assert.equal((await jakub.post(extend, { _csrf: csrf, deadline: inDays(3) })).status, 303)
    page = await textOf(jakub.get(routes.meetings.show.href({ key })))
    assert.match(page, /Hlasování je prodloužené do /)
    assert.match(page, /Hlasuje se/)
    assert.equal((await vote(eva, key, ['no', 'no'])).status, 303)

    await jakub.post(extend, { _csrf: csrf, deadline: inDays(4) })
    assert.match(
      await textOf(jakub.get(routes.meetings.show.href({ key }))),
      /Hlasování už běží do [^<]+\. Prodloužení se neuložilo\./,
    )
  })
})
