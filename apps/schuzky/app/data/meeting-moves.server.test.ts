import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { MEETING_MOVES, type MeetingState, stateOn } from '../domain/meeting-state.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { effectiveState, move, stateIn } from './meeting-moves.server.ts'
import { createMeetingStore, type MeetingStore } from './meetings.server.ts'

/* 1 December in Prague; the meetings' last day of voting is 7 December. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const DEADLINE = Temporal.PlainDate.from('2026-12-07')
/* 8 December, the day after the deadline. */
const AFTER = Temporal.Instant.from('2026-12-08T09:00:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let counter = 0

async function created(): Promise<string> {
  counter += 1
  let result = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: DEADLINE,
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [
      { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
      { email: EVA, kind: 'domain', name: 'Eva Králová', viaGroup: null },
    ],
    organiser: JAKUB,
    place: '',
    slots: [Temporal.PlainDateTime.from('2026-12-10T18:00')],
    submissionKey: `submission-${counter}-abcdefgh`,
    title: 'Schůze výboru',
  })
  assert.equal(result.status, 'created')
  return result.status === 'created' ? result.key : ''
}

async function stored(key: string): Promise<string> {
  let found = await opened!.database.exec(sql`SELECT state FROM meetings WHERE key = ${key}`)
  return String(found.rows?.[0]?.['state'])
}

async function storeAs(key: string, state: MeetingState): Promise<void> {
  await opened!.database.exec(sql`UPDATE meetings SET state = ${state} WHERE key = ${key}`)
}

describe("a meeting's state", () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('reads a voting meeting as PickDate from the day after its deadline, writing nothing', async () => {
    let key = await created()
    let lastDay = Temporal.Instant.from('2026-12-07T22:59:00Z')
    assert.equal(await stateIn(opened!.database, key, lastDay), 'voting')
    assert.equal(await stateIn(opened!.database, key, AFTER), 'pick')
    assert.equal((await meetings.find(key, AFTER))?.state, 'pick')
    assert.equal((await meetings.current(EVA, AFTER))[0]?.state, 'pick')
    assert.equal(await stored(key), 'voting')
  })

  it('says in SQL what stateOn says, for every stored state on either side of the deadline', async () => {
    let key = await created()
    for (let state of Object.keys(MEETING_MOVES) as MeetingState[]) {
      await storeAs(key, state)
      for (let today of [DEADLINE, DEADLINE.add({ days: 1 })]) {
        let found = await opened!.database.exec(
          sql`SELECT ${effectiveState(today)} AS state FROM meetings WHERE key = ${key}`,
        )
        assert.equal(
          found.rows?.[0]?.['state'],
          stateOn({ deadline: DEADLINE, state }, today),
          `${state} on ${today}`,
        )
      }
    }
  })

  it('refuses a vote the day after the deadline', async () => {
    let key = await created()
    let found = (await meetings.find(key, AT))!
    let slot = found.slots[0]!.id
    let eva = found.invitees.find((invitee) => invitee.email === EVA)!.id
    let ballot = { choices: new Map([[slot, 'yes' as const]]), inviteeId: eva, key }
    assert.equal(await meetings.vote({ ...ballot, at: AFTER }), 'not-voting')
    assert.equal(await meetings.vote({ ...ballot, at: AT }), 'saved')
  })

  it('makes every move the table allows, from a meeting in its starting state', async () => {
    let key = await created()
    for (let [from, targets] of Object.entries(MEETING_MOVES) as [MeetingState, MeetingState[]][]) {
      for (let to of targets) {
        await storeAs(key, from)
        assert.equal(await move(opened!.database, key, to, AT), true, `${from} → ${to}`)
        assert.equal(await stored(key), to)
      }
    }
  })

  it('refuses a move the table does not allow, and a second identical move', async () => {
    let key = await created()
    await storeAs(key, 'past')
    assert.equal(await move(opened!.database, key, 'voting', AT), false)
    assert.equal(await stored(key), 'past')

    await storeAs(key, 'confirmed')
    assert.equal(await move(opened!.database, key, 'past', AT), true)
    assert.equal(await move(opened!.database, key, 'past', AT), false)
  })

  it('moves a voting meeting past its deadline as the PickDate it is read as', async () => {
    let key = await created()
    assert.equal(await move(opened!.database, key, 'voting', AT), false)
    assert.equal(
      await move(opened!.database, key, 'voting', AFTER, sql`, deadline = ${'2026-12-09'}`),
      true,
    )
    assert.equal((await meetings.find(key, AFTER))?.state, 'voting')
  })
})
