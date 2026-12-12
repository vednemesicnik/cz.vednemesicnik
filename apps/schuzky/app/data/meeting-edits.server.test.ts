import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import type { EditFormValues } from '../domain/meeting-edit.ts'
import { createCalendarEventStore, IN_FLIGHT } from './calendar-events.server.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createGuestLinkStore } from './guest-links.server.ts'
import {
  createMeetingStore,
  type Meeting,
  type MeetingStore,
  type NewInvitee,
  NOTICES_PER_DAY,
  type VoteValue,
} from './meetings.server.ts'

/* Editing a meeting while it votes (`14f`) and inviting more people to it. */

/* 1 December in Prague; voting runs until 7 December. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const LENKA = 'lenka.svobodova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let key: string

function domainUser(email: string, name: string): NewInvitee {
  return { email, kind: 'domain', name, viaGroup: null }
}

function guests(from: number, count: number): NewInvitee[] {
  return Array.from({ length: count }, (_, index) => ({
    email: `host${from + index}@external.test`,
    kind: 'guest',
    name: null,
    viaGroup: null,
  }))
}

async function found(): Promise<Meeting> {
  let meeting = await meetings.find(key, AT)
  if (meeting === null) throw new Error('no meeting')
  return meeting
}

async function vote(email: string, values: (VoteValue | null)[]): Promise<void> {
  let meeting = await found()
  let choices = new Map<number, VoteValue>()
  meeting.slots.forEach((slot, index) => {
    let value = values[index]
    if (value != null) choices.set(slot.id, value)
  })
  let inviteeId = meeting.invitees.find((invitee) => invitee.email === email)!.id
  assert.equal(await meetings.vote({ at: AT, choices, inviteeId, key }), 'saved')
}

/** The form as it would come back untouched, drawn from the meeting as it is now. */
async function formOf(changes: Partial<EditFormValues> = {}): Promise<EditFormValues> {
  let meeting = await found()
  let hasVotes = meeting.invitees.some((invitee) => invitee.votedAt !== null)
  return {
    areVotesVisible: meeting.areVotesVisible,
    deadline: meeting.deadline.toString(),
    description: meeting.description,
    drawn: {
      areVotesVisible: meeting.areVotesVisible,
      hasVotes,
      slotIds: meeting.slots.map((slot) => slot.id),
    },
    duration: String(meeting.durationMinutes),
    durationOther: '',
    place: meeting.place,
    removedSlots: [],
    slots: hasVotes
      ? []
      : meeting.slots.map((slot) => ({
          day: slot.startsAt.toPlainDate().toString(),
          time: slot.startsAt.toPlainTime().toString({ smallestUnit: 'minute' }),
        })),
    title: meeting.title,
    ...changes,
  }
}

async function edit(changes: Partial<EditFormValues> = {}) {
  return meetings.edit({ at: AT, dropping: null, form: await formOf(changes), key })
}

async function notices(kind: string): Promise<number> {
  let counted = await opened!.database.exec(
    sql`SELECT COUNT(*) AS n FROM notices WHERE meeting_key = ${key} AND kind = ${kind}`,
  )
  return Number(counted.rows?.[0]?.['n'])
}

beforeEach(async () => {
  await opened?.close()
  opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  meetings = createMeetingStore(opened.database)
  let result = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [
      domainUser(JAKUB, 'Jakub Novák'),
      domainUser(EVA, 'Eva Králová'),
      domainUser(LENKA, 'Lenka Svobodová'),
      { email: GUEST, kind: 'guest', name: null, viaGroup: null },
    ],
    organiser: JAKUB,
    place: 'Klubovna',
    slots: [
      Temporal.PlainDateTime.from('2026-12-08T18:00'),
      Temporal.PlainDateTime.from('2026-12-09T18:00'),
    ],
    submissionKey: 'submission-edits-abcd',
    title: 'Redakční rada · prosinec',
  })
  if (result.status !== 'created') throw new Error(result.status)
  key = result.key
})

after(async () => {
  await opened?.close()
  opened = undefined
})

describe('editing a meeting while voting', () => {
  it('saves the texts, the place and the deadline and writes to nobody', async () => {
    await vote(EVA, ['yes', 'no'])
    let result = await edit({
      deadline: '2026-12-05',
      description: 'Rozpis rubrik.',
      place: 'Kavárna',
      title: 'Porada',
    })
    assert.deepEqual(result, { added: [], changes: [], status: 'saved' })
    let meeting = await found()
    assert.deepEqual(
      [meeting.title, meeting.description, meeting.place, meeting.deadline.toString()],
      ['Porada', 'Rozpis rubrik.', 'Kavárna', '2026-12-05'],
    )
    assert.equal(meeting.votes.length, 2)
    assert.equal(await notices('dates-changed'), 0)
  })

  it('changes the length and the dates before the first vote and writes to nobody', async () => {
    let result = await edit({ duration: '60', slots: [{ day: '2026-12-10', time: '17:00' }] })
    assert.equal(result.status, 'saved')
    let meeting = await found()
    assert.equal(meeting.durationMinutes, 60)
    assert.deepEqual(
      meeting.slots.map((slot) => slot.startsAt.toString({ smallestUnit: 'minute' })),
      ['2026-12-10T17:00'],
    )
    assert.equal(await notices('dates-changed'), 0)
  })

  it('tells each voter but the organiser how they had voted at a removed date', async () => {
    await vote(JAKUB, ['yes', 'yes'])
    await vote(EVA, ['maybe', 'yes'])
    await vote(GUEST, ['no', null])
    let [first, second] = (await found()).slots
    let result = await edit({
      removedSlots: [first!.id],
      slots: [{ day: '2026-12-15', time: '18:00' }],
    })
    if (result.status !== 'saved') throw new Error(result.status)
    assert.deepEqual(
      result.changes.map((change) => [
        change.email,
        change.removed.map((date) => [
          date.startsAt.toString({ smallestUnit: 'minute' }),
          date.vote,
        ]),
        change.keepsVote,
        change.token !== null,
      ]),
      [
        [EVA, [['2026-12-08T18:00', 'maybe']], true, false],
        [GUEST, [['2026-12-08T18:00', 'no']], false, true],
      ],
    )
    assert.deepEqual(
      result.added.map((start) => start.toString({ smallestUnit: 'minute' })),
      ['2026-12-15T18:00'],
    )
    let meeting = await found()
    assert.equal(meeting.slots[0]?.id, second!.id)
    assert.deepEqual(new Set(meeting.votes.map((each) => each.slotId)), new Set([second!.id]))
    assert.equal(await notices('dates-changed'), 2)
  })

  it('says nothing of a vote to somebody whose choice the removed date lacks', async () => {
    await vote(EVA, [null, 'yes'])
    let result = await edit({ removedSlots: [(await found()).slots[0]!.id] })
    assert.equal(result.status === 'saved' && result.changes[0]?.removed[0]?.vote, null)
  })

  it('gives a guest a new personal link and keeps the one they have', async () => {
    await vote(GUEST, ['yes', 'no'])
    let result = await edit({ slots: [{ day: '2026-12-15', time: '18:00' }] })
    if (result.status !== 'saved') throw new Error(result.status)
    let links = createGuestLinkStore(opened!.database)
    let opening = await links.resolve(await found(), result.changes[0]!.token!, AT)
    assert.equal(opening.status, 'open')
    let held = await opened!.database.exec(
      sql`SELECT COUNT(*) AS n FROM guest_links WHERE revoked_at IS NULL`,
    )
    assert.equal(held.rows?.[0]?.['n'], 2)
  })

  it('writes one e-mail however often the same form comes', async () => {
    await vote(EVA, ['yes', 'no'])
    let form = await formOf({
      removedSlots: [(await found()).slots[0]!.id],
      slots: [{ day: '2026-12-15', time: '18:00' }],
    })
    let change = { at: AT, dropping: null, form, key }
    let [one, two] = [await meetings.edit(change), await meetings.edit(change)]
    assert.equal(one.status === 'saved' && one.changes.length, 1)
    assert.deepEqual(two, { added: [], changes: [], status: 'saved' })
    assert.equal(await notices('dates-changed'), 1)
  })

  it('never gives a new date the id of a removed one', async () => {
    await vote(EVA, ['yes', 'no'])
    let newest = Math.max(...(await found()).slots.map((slot) => slot.id))
    await edit({ removedSlots: [newest], slots: [{ day: '2026-12-15', time: '18:00' }] })
    let meeting = await found()
    assert.ok(meeting.slots.every((slot) => slot.id !== newest))
    assert.equal(
      await meetings.vote({
        at: AT,
        choices: new Map([[newest, 'yes']]),
        inviteeId: meeting.invitees[0]!.id,
        key,
      }),
      'unknown-slot',
    )
  })

  it('shows hidden votes only before the first vote', async () => {
    assert.equal((await edit({ areVotesVisible: false })).status, 'saved')
    assert.equal((await edit({ areVotesVisible: true })).status, 'saved')
    assert.equal((await edit({ areVotesVisible: false })).status, 'saved')
    let drawnBefore = await formOf({ areVotesVisible: true })
    await vote(EVA, ['yes', 'no'])
    assert.equal(
      (await meetings.edit({ at: AT, dropping: null, form: drawnBefore, key })).status,
      'locks-changed',
    )
    assert.equal((await found()).areVotesVisible, false)
  })

  it('saves nothing when a vote came while the form stood open and it changes the dates', async () => {
    let form = await formOf({ slots: [{ day: '2026-12-15', time: '18:00' }], title: 'Porada' })
    await vote(EVA, ['yes', 'no'])
    let result = await meetings.edit({ at: AT, dropping: null, form, key })
    assert.equal(result.status, 'locks-changed')
    let meeting = await found()
    assert.equal(meeting.title, 'Redakční rada · prosinec')
    assert.equal(meeting.slots.length, 2)
  })

  it('saves nothing once voting has ended', async () => {
    let later = Temporal.Instant.from('2026-12-08T09:00:00Z')
    let form = await formOf({ deadline: '2026-12-08', title: 'Porada' })
    assert.deepEqual(await meetings.edit({ at: later, dropping: null, form, key }), {
      status: 'not-voting',
    })
    assert.equal((await found()).title, 'Redakční rada · prosinec')
  })

  it('saves nothing when the e-mails do not fit in the organiser’s day', async () => {
    await vote(EVA, ['yes', 'no'])
    await vote(LENKA, ['yes', 'no'])
    let written = await opened!.database.exec(sql`SELECT COUNT(*) AS n FROM notices`)
    let inviteeId = (await found()).invitees[1]!.id
    let count = NOTICES_PER_DAY - 1 - Number(written.rows?.[0]?.['n'])
    await opened!.database.exec(
      sql`WITH RECURSIVE counter(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM counter WHERE n < ${count})
        INSERT INTO notices (meeting_key, invitee_id, organiser_email, kind, status, created_at)
        SELECT ${key}, ${inviteeId}, ${JAKUB}, 'invitation', 'sent', '2026-12-01T09:00:00.000Z'
        FROM counter`,
    )
    let slots = [{ day: '2026-12-15', time: '18:00' }]
    assert.deepEqual(await edit({ slots }), {
      recipients: 2,
      remaining: 1,
      status: 'notice-cap',
    })
    assert.equal((await found()).slots.length, 2)
    // What sends nothing is not held by the cap.
    assert.equal((await edit({ title: 'Porada' })).status, 'saved')
  })
})

describe('inviting more people while voting', () => {
  it('invites only those who are not in the meeting yet', async () => {
    let result = await meetings.invite({
      at: AT,
      dropping: null,
      invitees: [
        domainUser(EVA, 'Eva Králová'),
        {
          ...domainUser('petr.svoboda@vednemesicnik.test', 'Petr Svoboda'),
          viaGroup: 'rada@vednemesicnik.test',
        },
        ...guests(1, 1),
      ],
      key,
    })
    if (result.status !== 'invited') throw new Error(result.status)
    assert.equal(result.skipped, 1)
    assert.deepEqual(
      result.invitations.map((invitation) => [invitation.email, invitation.token !== null]),
      [
        ['petr.svoboda@vednemesicnik.test', false],
        ['host1@external.test', true],
      ],
    )
    let meeting = await found()
    assert.equal(meeting.invitees.length, 6)
    assert.equal(meeting.invitees[4]?.viaGroup, 'rada@vednemesicnik.test')
    assert.equal(await notices('invitation'), 5)
  })

  it('refuses whole what does not fit in sixty', async () => {
    let more = (count: number) =>
      meetings.invite({ at: AT, dropping: null, invitees: guests(1, count), key })
    assert.deepEqual(await more(57), { room: 56, status: 'too-many' })
    assert.equal((await found()).invitees.length, 4)
    assert.equal((await more(56)).status, 'invited')
    assert.equal((await found()).invitees.length, 60)
  })

  it('invites nobody once voting has ended', async () => {
    let later = Temporal.Instant.from('2026-12-08T09:00:00Z')
    assert.deepEqual(
      await meetings.invite({ at: later, dropping: null, invitees: guests(1, 1), key }),
      { status: 'not-voting' },
    )
  })
})

describe('a confirmation that is not settled', () => {
  async function attempt(at: Temporal.Instant) {
    let events = createCalendarEventStore(opened!.database)
    let slotId = (await found()).slots[0]!.id
    await events.begin({ at, hasMeet: false, key, slotId })
    let pending = await events.pending(key)
    if (pending === null) throw new Error('no attempt')
    return { events, pending, slotId }
  }

  it('holds a save and an invitation until it is dropped with them', async () => {
    let { events, pending } = await attempt(AT)
    assert.deepEqual(await edit({ title: 'Porada' }), { status: 'confirming' })
    let invitees = guests(1, 1)
    assert.deepEqual(await meetings.invite({ at: AT, dropping: null, invitees, key }), {
      status: 'confirming',
    })

    let dropping = { attemptedAt: pending.attemptedAt, eventId: pending.eventId }
    let form = await formOf({ title: 'Porada' })
    assert.equal((await meetings.edit({ at: AT, dropping, form, key })).status, 'saved')
    assert.equal(await events.pending(key), null)
  })

  it('wins when it was sent again after the caller settled it', async () => {
    let { events, pending, slotId } = await attempt(AT)
    let dropping = { attemptedAt: pending.attemptedAt, eventId: pending.eventId }
    let later = AT.add(IN_FLIGHT)
    await events.begin({ at: later, hasMeet: false, key, retaking: pending.eventId, slotId })

    let form = await formOf({ title: 'Porada' })
    assert.deepEqual(await meetings.edit({ at: later, dropping, form, key }), {
      status: 'confirming',
    })
    assert.notEqual(await events.pending(key), null)
  })
})
