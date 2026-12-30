import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { routes } from '../../routes.ts'
import { EVA, MARIE, textOf } from '../../test-app.server.ts'
import { CONFIRMED_TEXT } from './confirmed-text.ts'
import { DATES_TEXT } from './dates-text.ts'
import {
  type Browser,
  confirmDate,
  create,
  GUEST,
  guestBrowser,
  inDays,
  KAREL,
  keyOf,
  moveSlot,
  organiser,
  plain,
  setState,
  signedIn,
  slotIdsOf,
  startMeetings,
  testApp,
  vote,
} from './meeting-steps.server.ts'

/** The section's heading; the table's own heading follows it. */
const DATES = />Termíny </

const TABLE_SECTION = '<section data-overview-section'

async function pageOf(browser: Browser, key: string): Promise<string> {
  return plain(await textOf(browser.get(routes.meetings.show.href({ key }))))
}

/** The dates _Vybrat_ leads to, in the order it stands on the page. */
function picksOf(html: string): string[] {
  return [...html.matchAll(/href="\/m\/[^/"]+\/confirm\/([a-z0-9]+)"/g)].map((match) => match[1]!)
}

function countOf(html: string, pattern: RegExp): number {
  return [...html.matchAll(pattern)].length
}

describe('Termíny (40b)', () => {
  beforeEach(async () => {
    await startMeetings('dates')
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('ranks the dates over the table, with Vybrat and Připomenout once', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST] }))
    let [first, second] = await slotIdsOf(jakub, key)
    await vote(await signedIn(EVA), key, ['no', 'yes'])

    let page = await pageOf(jakub, key)
    assert.deepEqual(picksOf(page), [second, first])
    assert.equal(countOf(page, />Vybrat</g), 2)
    assert.equal(countOf(page, />Připomenout</g), 1)
    assert.equal(countOf(page, /Bez hlasu: /g), 1)
    assert.equal(countOf(page, /hlasovalo 1 z 4/g), 1)
    /* The list and the table mark the same date. */
    assert.equal(countOf(page, />Nejvíc Můžu</g), 2)
    assert.ok(page.search(DATES) < page.indexOf(TABLE_SECTION))
    let table = page.slice(page.indexOf(TABLE_SECTION))
    assert.doesNotMatch(table, />Vybrat<|>Připomenout<|Bez hlasu: /)
    assert.match(table, />Celkem</)
  })

  it('stands for one date and while a date is picked, with hidden votes too', async () => {
    let jakub = await organiser()
    let key = keyOf(
      await create(jakub, {
        group: [],
        invitee: [EVA.email],
        slot_day: [inDays(7)],
        slot_time: ['18:00'],
        votes_visible: [],
      }),
    )
    assert.match(await pageOf(jakub, key), DATES)
    await setState(key, 'pick')
    let page = await pageOf(jakub, key)
    assert.match(page, DATES)
    assert.equal(picksOf(page).length, 1)
    assert.match(page, /Bez hlasu: /)
    assert.doesNotMatch(page, />Připomenout</)
    assert.match(page, />Hlasy <span[^>]*>hlasy ostatních vidíte jen vy</)
  })

  it('folds five people without a vote, with the reminder or its refusal outside (14ag)', async () => {
    let jakub = await organiser()
    let invitee = [EVA.email, KAREL, MARIE.email, GUEST, 'petra.dvorakova@external.test']
    let key = keyOf(await create(jakub, { group: [], invitee }))
    let show = routes.meetings.show.href({ key })
    /* From the summary to the table: the names, then what is outside the fold. */
    let foldOf = (page: string) => page.slice(page.indexOf('Bez hlasu: 5 lidí')).split('</details>')

    let [names, outside] = foldOf(await pageOf(jakub, key))
    assert.match(names!, /<\/summary>[\s\S]*Karel Černý/)
    assert.match(outside!, />Připomenout</)

    await jakub.post(routes.meetings.remind.href({ key }), { _csrf: await jakub.csrfToken(show) })
    /* The second page, since the first says in a message that the reminder went. */
    await pageOf(jakub, key)
    let [, refused] = foldOf(await pageOf(jakub, key))
    assert.match(refused!.slice(0, refused!.indexOf(TABLE_SECTION)), /Připomínka odešla/)
    assert.doesNotMatch(refused!, />Připomenout</)
  })

  it('says under the dates that a tie was broken (14ag)', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    await vote(jakub, key, ['yes', 'yes'])
    let tieRule = plain(DATES_TEXT.tieBroken)
    assert.equal((await pageOf(jakub, key)).split(tieRule).length, 1)

    await vote(await signedIn(EVA), key, ['maybe', 'no'])
    let page = await pageOf(jakub, key)
    assert.equal(page.split(tieRule).length, 2)
    assert.ok(page.indexOf(tieRule) < page.indexOf(TABLE_SECTION))
  })

  it('says once that a begun date is left out, to an invitee under their table', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email] }))
    let [first] = await slotIdsOf(jakub, key)
    await vote(jakub, key, ['yes', 'maybe'])
    await moveSlot(first!)

    let sentence = plain(CONFIRMED_TEXT.begunSkipped)
    let own = await pageOf(jakub, key)
    assert.equal(own.split(sentence).length, 2)
    assert.ok(own.indexOf(sentence) < own.indexOf(TABLE_SECTION))
    let invitees = await pageOf(await signedIn(EVA), key)
    assert.equal(invitees.split(sentence).length, 2)
    assert.ok(invitees.indexOf(sentence) > invitees.indexOf(TABLE_SECTION))
  })

  it('is nobody’s but the organiser’s, and gone once a date is confirmed', async () => {
    let jakub = await organiser()
    let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, GUEST] }))
    let [first] = await slotIdsOf(jakub, key)
    for (let browser of [await signedIn(EVA), await guestBrowser(key)]) {
      let page = await pageOf(browser, key)
      assert.doesNotMatch(page, DATES)
      assert.match(page, />Hlasy ostatních <span[^>]*>hlasovalo 0 z 3</)
    }

    await confirmDate(jakub, key, first!)
    let confirmed = await pageOf(jakub, key)
    assert.doesNotMatch(confirmed, DATES)
    assert.match(confirmed, />Hlasy <span[^>]*>hlasovalo 0 z 3</)
    assert.doesNotMatch(confirmed, /Bez hlasu: /)
  })
})
