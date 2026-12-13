import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { openDatabase } from '../../data/database.server.ts'
import { hashToken, newToken } from '../../data/meetings.server.ts'
import { now, stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { EVA, MARIE, textOf } from '../../test-app.server.ts'
import { ESTIMATE_TEXT } from './estimate-text.ts'
import {
  assertSays,
  type Browser,
  confirmDate,
  create,
  GUEST,
  guestBrowser,
  guestVote,
  inDays,
  KAREL,
  keyOf,
  organiser,
  plain,
  setDeadline,
  setState,
  signedIn,
  slotIdsOf,
  startMeetings,
  testApp,
  vote,
  write,
  yesterday,
} from './meeting-steps.server.ts'
import { meetingWithLink, visitorSend } from './open-link-steps.server.ts'

/* Every word the page has for what a calendar says; the open link's form names the calendar's
   invitation too. */
const ESTIMATE_WORDS = /volno|obsazeno|nevíme|odhad|podle kalendáře|váš kalendář/

/** Karel and Eva are busy at the first of the two dates `create` proposes. */
function fillCalendars(): void {
  for (let email of [KAREL, EVA.email]) {
    testApp.calendar.addBusy(email, {
      end: Temporal.PlainDateTime.from(`${inDays(7)}T20:00`),
      start: Temporal.PlainDateTime.from(`${inDays(7)}T17:00`),
    })
  }
}

/** Jakub's meeting with Eva, Karel and a guest. */
async function meetingWith(fields: Record<string, string | string[]> = {}) {
  let jakub = await organiser()
  let key = keyOf(await create(jakub, { group: [], invitee: [EVA.email, KAREL, GUEST], ...fields }))
  return { jakub, key }
}

function pageOf(browser: Browser, key: string): Promise<string> {
  return textOf(browser.get(routes.meetings.show.href({ key })))
}

/** The row of `name` in the overview. */
function rowOf(html: string, name: string): string {
  let overview = html.slice(html.indexOf('data-overview-head'))
  let start = overview.indexOf(`>${name}<`)
  return start === -1 ? '' : overview.slice(start, overview.indexOf('</tr>', start))
}

/** What the cells of a row say, in the dates' order. */
function cellsOf(row: string): string[] {
  return [...row.matchAll(/data-tone="([a-z]+)" data-vote-cell=""/g)].map((match) => match[1] ?? '')
}

/** Every row of every table but when a session was last used, to tell that nothing was written. */
async function dump(): Promise<string> {
  let opened = openDatabase(testApp.databaseFile)
  try {
    let tables = await opened.database.exec(
      sql`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`,
    )
    let rows: unknown[] = []
    for (let { name } of tables.rows ?? []) {
      let table = String(name)
      rows.push([table, (await opened.database.exec(`SELECT * FROM "${table}"`)).rows])
    }
    return JSON.stringify(rows, (name, value: unknown) =>
      name === 'last_seen_at' ? undefined : value,
    )
  } finally {
    await opened.close()
  }
}

describe('A member who has not voted, as their calendar says (13a)', () => {
  beforeEach(async () => {
    await startMeetings('estimate')
    fillCalendars()
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('shows as free or busy until they vote', async () => {
    let { jakub, key } = await meetingWith()
    let before = await pageOf(jakub, key)
    assert.deepEqual(cellsOf(rowOf(before, 'Eva Malá')), ['busy', 'free'])
    assert.match(rowOf(before, 'Eva Malá'), /bez hlasu · odhad/)
    assert.deepEqual(cellsOf(rowOf(before, GUEST)), ['unknown', 'unknown'])
    assert.match(rowOf(before, GUEST), />nevíme</)
    assertSays(before, ESTIMATE_TEXT.explained)

    let eva = await signedIn()
    await vote(eva, key, ['maybe', 'yes'])
    let after = rowOf(await pageOf(jakub, key), 'Eva Malá')
    assert.deepEqual(cellsOf(after), ['maybe', 'yes'])
    assert.doesNotMatch(after, ESTIMATE_WORDS)
  })

  it('writes nothing to the database', async () => {
    let { jakub, key } = await meetingWith()
    // The sign-in and the created meeting's toast write before this.
    await pageOf(jakub, key)
    let before = await dump()
    testApp.app.forgetFreeBusy()
    let html = await pageOf(jakub, key)
    assert.match(html, />obsazeno</)
    assert.equal(await dump(), before)
  })

  it('asks about members without a vote only, and not again at the next page', async () => {
    let { jakub, key } = await meetingWith()
    await pageOf(jakub, key)
    await pageOf(jakub, key)
    let asked = new Set(testApp.calendar.busyCalls.flatMap((call) => call.addresses))
    assert.deepEqual([...asked].sort(), [EVA.email, 'jakub.novak@vednemesicnik.test', KAREL].sort())
    let months = new Set(testApp.calendar.busyCalls.map((call) => call.from.toString()))
    assert.equal(testApp.calendar.busyCalls.length, months.size)
  })

  it('holds the page up for two seconds at most', async () => {
    let { jakub, key } = await meetingWith()
    testApp.app.forgetFreeBusy()
    testApp.calendar.setBusyDelay(10_000)
    let asked = performance.now()
    let html = await pageOf(jakub, key)
    let took = performance.now() - asked
    assert.ok(took >= 1_900 && took < 4_000, `The page took ${Math.round(took)} ms.`)
    assert.deepEqual(cellsOf(rowOf(html, 'Eva Malá')), ['unknown', 'unknown'])
    assertSays(html, ESTIMATE_TEXT.silent)
  })

  it('takes a calendar that is not shared or does not answer as not known', async () => {
    let { jakub, key } = await meetingWith()
    testApp.calendar.share(EVA.email, false)
    let unshared = await pageOf(jakub, key)
    assert.deepEqual(cellsOf(rowOf(unshared, 'Eva Malá')), ['unknown', 'unknown'])
    assert.doesNotMatch(rowOf(unshared, 'Eva Malá'), /odhad/)
    assert.deepEqual(cellsOf(rowOf(unshared, 'Karel Černý')), ['busy', 'free'])
    assertSays(unshared, ESTIMATE_TEXT.explained)
    assert.ok(!unshared.includes(plain(ESTIMATE_TEXT.silent)))

    testApp.app.forgetFreeBusy()
    testApp.calendar.setMode('unavailable')
    let silent = await pageOf(jakub, key)
    assert.deepEqual(cellsOf(rowOf(silent, 'Karel Černý')), ['unknown', 'unknown'])
    assert.match(rowOf(silent, 'Karel Černý'), />nevíme</)
    assertSays(silent, `${ESTIMATE_TEXT.explained} ${ESTIMATE_TEXT.silent}`)
  })

  it('stays while the organiser picks, at dates ahead, and goes once the meeting is decided', async () => {
    let { jakub, key } = await meetingWith()
    let [first = 0, second = 0] = await slotIdsOf(jakub, key)
    await setDeadline(key, inDays(-1))
    await setState(key, 'pick')
    await write(sql`UPDATE slots SET starts_at = ${yesterday()} WHERE id = ${first}`)
    let picking = rowOf(await pageOf(jakub, key), 'Eva Malá')
    assert.deepEqual(cellsOf(picking), ['unknown', 'free'])
    assert.match(picking, />bez hlasu</)

    assert.equal((await confirmDate(jakub, key, second)).status, 303)
    testApp.app.forgetFreeBusy()
    let calls = testApp.calendar.busyCalls.length
    let confirmed = await pageOf(jakub, key)
    assert.doesNotMatch(confirmed, />volno<|>obsazeno<|>nevíme<|odhad/)
    await setState(key, 'cancelled')
    assert.doesNotMatch(await pageOf(jakub, key), />volno<|>obsazeno<|>nevíme<|odhad/)
    assert.equal(testApp.calendar.busyCalls.length, calls)
  })

  it('shows an invitee of hidden votes their own calendar alone', async () => {
    let { jakub, key } = await meetingWith({ votes_visible: [] })
    let eva = await signedIn()
    let before = testApp.calendar.busyCalls.length
    let evas = await pageOf(eva, key)
    assert.match(evas, /váš kalendář: obsazeno/)
    assert.doesNotMatch(evas, /data-vote-cell|odhad/)
    assert.deepEqual(
      [...new Set(testApp.calendar.busyCalls.slice(before).flatMap((call) => call.addresses))],
      [EVA.email],
    )
    assert.deepEqual(cellsOf(rowOf(await pageOf(jakub, key), 'Karel Černý')), ['busy', 'free'])
  })
})

describe('The voter’s own calendar in their form (13a, 13f)', () => {
  beforeEach(async () => {
    await startMeetings('own-calendar')
    fillCalendars()
  })

  afterEach(async () => {
    await testApp.close()
  })

  it('stands beside each date with the button that fills the form, also after the vote', async () => {
    let { key } = await meetingWith()
    let eva = await signedIn()
    for (let isSent of [false, true]) {
      if (isSent) await vote(eva, key, ['yes', 'yes'])
      let html = await pageOf(eva, key)
      let form = html.slice(html.indexOf('Váš hlas'), html.indexOf('Hlasy ostatních'))
      assert.equal(form.split('váš kalendář: obsazeno').length - 1, 1)
      assert.equal(form.split('váš kalendář: volno').length - 1, 1)
      assert.ok(form.includes(`>${plain(ESTIMATE_TEXT.fill)}</button>`))
    }
  })

  it('names the dates it does not know beside those it does (13i)', async () => {
    let jakub = await organiser()
    let eva = await signedIn()
    let fields = { group: [], invitee: [EVA.email] }
    let near = keyOf(await create(jakub, { ...fields, slot_day: inDays(7), slot_time: '18:00' }))
    await pageOf(eva, near)
    // The month of the first date is remembered; the other one no longer gets an answer.
    testApp.calendar.setMode('unavailable')
    let far = keyOf(await create(jakub, { ...fields, slot_day: [inDays(7), inDays(40)] }))
    let html = await pageOf(eva, far)
    let form = html.slice(html.indexOf('Váš hlas'), html.indexOf('Hlasy ostatních'))
    assert.match(form, /váš kalendář: obsazeno/)
    assert.match(form, /váš kalendář: nevíme/)
    assertSays(form, ESTIMATE_TEXT.fill)
    // The island is handed the known date alone.
    let [first = 0] = await slotIdsOf(eva, far)
    assert.match(html, new RegExp(`"choices":\\[\\{"name":"slot-${first}","value":"no"\\}\\]`))
  })

  it('says nothing and offers nothing while the calendar is not known', async () => {
    let { key } = await meetingWith()
    testApp.calendar.share(EVA.email, false)
    let html = await pageOf(await signedIn(), key)
    assert.doesNotMatch(html, /váš kalendář/)
    assert.ok(!html.includes(plain(ESTIMATE_TEXT.fill)))
  })

  it('stands in the organiser’s form where they open it', async () => {
    let { jakub, key } = await meetingWith()
    assert.ok(!(await pageOf(jakub, key)).includes(plain(ESTIMATE_TEXT.fill)))
    let opened = await textOf(jakub.get(routes.meetings.editVote.href({ key })))
    assertSays(opened, ESTIMATE_TEXT.fill)
  })
})

describe('A calendar’s estimate and a viewer outside the domain (security.md § Calendar data)', () => {
  beforeEach(async () => {
    await startMeetings('estimate-privacy')
    fillCalendars()
  })

  afterEach(async () => {
    await testApp.close()
  })

  /** Neither the page nor a call to the calendar tells the viewer anything. */
  function assertTellsNothing(html: string): void {
    assert.match(html, /Eva Malá/)
    assert.doesNotMatch(html, ESTIMATE_WORDS)
    assert.deepEqual(testApp.calendar.busyCalls, [])
  }

  it('shows a guest none of it and asks no calendar, after a refused vote too', async () => {
    let { key } = await meetingWith()
    let guest = await guestBrowser(key)
    assertTellsNothing(await pageOf(guest, key))
    let refused = await guestVote(guest, key, ['yes', 'yes'], '')
    assert.equal(refused.status, 400)
    assertTellsNothing(await textOf(refused))
  })

  it('shows none of it to somebody on the domain who came by a guest’s link', async () => {
    let { key } = await meetingWith()
    let token = newToken()
    await write(
      sql`INSERT INTO guest_links (invitee_id, token_hash, created_at)
        SELECT id, ${hashToken(token)}, ${stamp(now())} FROM invitees
        WHERE meeting_key = ${key} AND email = ${EVA.email}`,
    )
    let eva = testApp.browser()
    await eva.get(routes.meetings.openLink.href({ key, token }))
    let html = await pageOf(eva, key)
    assert.match(html, /Odeslat hlas/)
    assertTellsNothing(html)
  })

  it('shows none of it to a visitor of the open link, after a refused send too', async () => {
    let { key, path } = await meetingWithLink({ invitee: [EVA.email, GUEST] })
    assert.ok(key !== '')
    // Jakub's own page was drawn to read the link; the calendars are asked anew from here on.
    testApp.app.forgetFreeBusy()
    testApp.calendar.forgetBusyCalls()
    let visitor = testApp.browser()
    assertTellsNothing(await textOf(visitor.get(path)))
    let refused = await visitorSend(visitor, path, { email: 'nikdo' })
    assert.equal(refused.status, 400)
    assertTellsNothing(await textOf(refused))
  })

  it('treats a member who joined through the open link as anybody invited', async () => {
    let { key, path } = await meetingWithLink({ invitee: [EVA.email, GUEST] })
    let marie = await signedIn(MARIE)
    await marie.get(path)
    let html = await pageOf(marie, key)
    assert.deepEqual(cellsOf(rowOf(html, 'Eva Malá')), ['busy', 'free'])
    assert.match(html, /váš kalendář: volno/)
  })

  it('shows none of it to a member who is not invited', async () => {
    let { key } = await meetingWith()
    let marie = await signedIn(MARIE)
    let html = await pageOf(marie, key)
    assert.doesNotMatch(html, ESTIMATE_WORDS)
    assert.deepEqual(testApp.calendar.busyCalls, [])
  })
})
