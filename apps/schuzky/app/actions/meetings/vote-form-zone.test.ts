import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { now, pragueDate } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { MARIE, textOf } from '../../test-app.server.ts'
import {
  type Browser,
  GUEST,
  guestBrowser,
  setState,
  signedIn,
  startMeetings,
  testApp,
} from './meeting-steps.server.ts'
import { meetingWithLink } from './open-link-steps.server.ts'

/* Next year's winter and summer: always ahead, and always on both sides of a clock change. */
const NEXT_YEAR = pragueDate(now()).year + 1
const WINTER = [`${NEXT_YEAR}-01-19`, `${NEXT_YEAR}-01-21`]
const SUMMER = [`${NEXT_YEAR}-07-19`, `${NEXT_YEAR}-07-21`]
const BOTH = [`${NEXT_YEAR}-01-19`, `${NEXT_YEAR}-07-19`]

/** The vote form on `days` as a member, a guest, a visitor and the organiser get it. */
async function formsOn(days: string[]): Promise<{ forms: string[]; jakub: Browser; key: string }> {
  let { jakub, key, path } = await meetingWithLink({
    invitee: [MARIE.email, GUEST],
    slot_day: days,
  })
  let show = routes.meetings.show.href({ key })
  let marie = await signedIn(MARIE)
  let guest = await guestBrowser(key)
  let forms = [
    await textOf(marie.get(show)),
    await textOf(guest.get(show)),
    await textOf(testApp.browser().get(path)),
    await textOf(jakub.get(routes.meetings.editVote.href({ key }))),
  ]
  for (let html of forms) assert.match(html, /name="slot-[a-z0-9]+"/)
  return { forms, jakub, key }
}

describe('The zone of the dates to vote on (13a, 13b, 13k, 17c)', () => {
  beforeEach(async () => {
    await startMeetings('vote-zone')
  })

  afterEach(async () => {
    await testApp.close()
  })

  for (let { days, zone } of [
    { days: WINTER, zone: 'SEČ' },
    { days: SUMMER, zone: 'SELČ' },
  ]) {
    it(`says ${zone} once, as the name of the group of dates`, async () => {
      let { forms } = await formsOn(days)
      for (let html of forms) {
        assert.equal(html.match(/SEČ|SELČ/g)?.length, 1)
        let id = new RegExp(`<p id="([^"]+)"[^>]*>Časy v ${zone}</p>`).exec(html)?.[1]
        assert.ok(id !== undefined, 'the row stands over the dates')
        let group = html.match(/<div[^>]*role="group"[^>]*>/g)?.join('') ?? ''
        assert.ok(group.includes(`aria-labelledby="${id}"`), 'the row names the group')
      }
    })
  }

  it('says the zone at each time across a clock change, with no row over the dates', async () => {
    let { forms } = await formsOn(BOTH)
    for (let html of forms) {
      assert.deepEqual(html.match(/18:00–19:30 (SEČ|SELČ)/g), [
        '18:00–19:30 SEČ',
        '18:00–19:30 SELČ',
      ])
      assert.doesNotMatch(html, /Časy v/)
    }
  })

  it('says no zone where nobody votes: on the organiser’s page and after voting', async () => {
    let { jakub, key } = await formsOn(WINTER)
    let show = routes.meetings.show.href({ key })
    assert.doesNotMatch(await textOf(jakub.get(show)), /SEČ|SELČ/)
    await setState(key, 'pick')
    let marie = await signedIn(MARIE)
    assert.doesNotMatch(await textOf(marie.get(show)), /SEČ|SELČ/)
  })
})
