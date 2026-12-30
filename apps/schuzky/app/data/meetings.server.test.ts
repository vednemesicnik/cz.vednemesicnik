import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import type { MeetingState } from '../domain/meeting-state.ts'
import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import {
  ARCHIVE_PAGE_SIZE,
  createMeetingStore,
  hashToken,
  type MeetingStore,
  MEETINGS_PER_DAY,
  type NewMeeting,
  NOTICES_PER_DAY,
} from './meetings.server.ts'
import { createNoticeStore } from './notices.server.ts'
import {
  guestLinks,
  meetings as meetingsTable,
  notices as noticesTable,
  invitedPeople,
  slots,
  votes,
} from './schema.generated.ts'
import { insertSlots } from './slots.server.ts'

/* 23:30 in Prague on 1 December, half an hour before the day turns. */
const AT = Temporal.Instant.from('2026-12-01T22:30:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let counter = 0

function meeting(overrides: Partial<NewMeeting> = {}): NewMeeting {
  counter += 1
  return {
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [
      { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
      {
        email: EVA,
        kind: 'domain',
        name: 'Eva Králová',
        viaGroup: 'redakcni-rada@vednemesicnik.test',
      },
      { email: GUEST, kind: 'guest', name: null, viaGroup: null },
    ],
    organiser: JAKUB,
    place: '',
    slots: [Temporal.PlainDateTime.from('2026-12-08T18:00')],
    submissionKey: `submission-${counter}-abcdefgh`,
    title: 'Redakční rada · prosinec',
    ...overrides,
  }
}

/** What became of each e-mail, in the order they were written. */
async function noticeStatuses(): Promise<string[]> {
  let found = await opened!.database.exec(sql`SELECT * FROM notices ORDER BY rowid`)
  return readTableRows(noticesTable, found).map((notice) => notice.status)
}

describe('the meetings', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
  })

  after(async () => {
    await opened?.close()
  })

  it('saves a meeting with its dates, its invitees once each and a pending invitation for all but the organiser', async () => {
    let result = await meetings.create(meeting())
    assert.equal(result.status, 'created')
    if (result.status !== 'created') return

    let found = await meetings.find(result.key, AT)
    assert.ok(found)
    assert.equal(found.state, 'voting')
    assert.deepEqual(
      found.invitees.map((invitee) => [invitee.email, invitee.kind, invitee.viaGroup]),
      [
        [JAKUB, 'domain', null],
        [EVA, 'domain', 'redakcni-rada@vednemesicnik.test'],
        [GUEST, 'guest', null],
      ],
    )
    assert.deepEqual(
      found.slots.map((slot) => slot.startsAt.toString({ smallestUnit: 'minute' })),
      ['2026-12-08T18:00'],
    )
    assert.deepEqual(
      result.invitations.map((invitation) => [invitation.email, invitation.isGuest]),
      [
        [EVA, false],
        [GUEST, true],
      ],
    )
    assert.deepEqual(await noticeStatuses(), ['pending', 'pending'])
  })

  it('keeps a guest’s token only as its SHA-256', async () => {
    let result = await meetings.create(meeting())
    assert.equal(result.status, 'created')
    if (result.status !== 'created') return

    let token = result.invitations.find((invitation) => invitation.isGuest)?.token
    assert.ok(token)
    assert.equal(Buffer.from(token, 'base64url').length, 32)
    let links = await opened!.database.findMany(guestLinks)
    assert.deepEqual(
      links.map((row) => row.token_hash),
      [hashToken(token)],
    )
    let dump = JSON.stringify(links)
    assert.doesNotMatch(dump, new RegExp(token))
    // A domain invitee has no link: they sign in.
    assert.equal(result.invitations.find((invitation) => !invitation.isGuest)?.token, null)
  })

  it('answers the meeting the first send saved when the same form comes again', async () => {
    let first = meeting()
    let created = await meetings.create(first)
    let again = await meetings.create({ ...first })
    assert.equal(created.status, 'created')
    assert.deepEqual(again, { key: (created as { key: string }).key, status: 'existing' })
    assert.equal(await opened!.database.count(meetingsTable), 1)
  })

  it('refuses the eleventh meeting of a Prague day and takes one after midnight', async () => {
    for (let index = 0; index < MEETINGS_PER_DAY; index += 1) {
      assert.equal((await meetings.create(meeting())).status, 'created')
    }
    assert.equal((await meetings.create(meeting())).status, 'meeting-cap')
    let tomorrow = AT.add({ minutes: 30 })
    assert.equal((await meetings.create(meeting({ at: tomorrow }))).status, 'created')
  })

  it('counts the e-mails of the day before any leaves, so two saves cannot both slip under 300', async () => {
    let guests = (from: number, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        email: `host${from + index}@external.test`,
        kind: 'guest' as const,
        name: null,
        viaGroup: null,
      }))
    let organiser = { email: JAKUB, kind: 'domain' as const, name: 'Jakub Novák', viaGroup: null }

    for (let index = 0; index < 5; index += 1) {
      let result = await meetings.create(
        meeting({ invitees: [organiser, ...guests(index * 59, 59)] }),
      )
      assert.equal(result.status, 'created')
    }
    // 295 so far: five more may go, six may not.
    let [refused, taken] = await Promise.all([
      meetings.create(meeting({ invitees: [organiser, ...guests(1000, 6)] })),
      meetings.create(meeting({ invitees: [organiser, ...guests(2000, 5)] })),
    ])
    assert.deepEqual(refused, { remaining: NOTICES_PER_DAY - 295, status: 'notice-cap' })
    assert.equal(taken.status, 'created')
    assert.deepEqual(
      await meetings.create(meeting({ invitees: [organiser, ...guests(3000, 1)] })),
      { remaining: 0, status: 'notice-cap' },
    )
  })

  it('marks an invitation sent or failed, and the meeting stays either way', async () => {
    let result = await meetings.create(meeting())
    if (result.status !== 'created') throw new Error('not created')
    let notices = createNoticeStore(opened!.database)
    let [first, second] = result.invitations
    await notices.mark(first!.noticeId, 'sent')
    await notices.mark(second!.noticeId, 'failed')
    assert.deepEqual(await noticeStatuses(), ['sent', 'failed'])
    assert.ok(await meetings.find(result.key, AT))
  })

  it('keeps a domain name current and never names a guest', async () => {
    await meetings.create(meeting())
    await meetings.create(
      meeting({
        invitees: [
          { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
          { email: EVA, kind: 'domain', name: 'Eva Králová-Nová', viaGroup: null },
          { email: GUEST, kind: 'guest', name: 'Typed by the organiser', viaGroup: null },
        ],
      }),
    )
    let people = await opened!.database.findMany(invitedPeople, { orderBy: ['email', 'asc'] })
    assert.deepEqual(
      people.map((row) => [row.email, row.name]),
      [
        [EVA, 'Eva Králová-Nová'],
        [JAKUB, 'Jakub Novák'],
        [GUEST, null],
      ],
    )
  })

  it('keeps the name it has when a domain account comes with its address in place of one', async () => {
    await meetings.create(meeting())
    await meetings.create(
      meeting({ invitees: [{ email: EVA, kind: 'domain', name: EVA, viaGroup: null }] }),
    )
    let eva = await opened!.database.find(invitedPeople, { email: EVA })
    assert.equal(eva?.name, 'Eva Králová')
  })

  it('finds nothing for an unknown key', async () => {
    assert.equal(await meetings.find('nothing-here', AT), null)
  })
})

describe('the votes', () => {
  let key: string
  let slotIds: string[]
  let inviteeOf: (email: string) => string
  let own: OpenDatabase | undefined

  /* A database of its own: the meetings' suite closes theirs after it. */
  beforeEach(async () => {
    await own?.close()
    own = openDatabase(':memory:')
    opened = own
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
    let result = await meetings.create(
      meeting({
        areVotesVisible: false,
        slots: [
          Temporal.PlainDateTime.from('2026-12-08T18:00'),
          Temporal.PlainDateTime.from('2026-12-09T18:00'),
        ],
      }),
    )
    assert.equal(result.status, 'created')
    if (result.status !== 'created') return
    key = result.key
    let found = await meetings.find(key, AT)
    assert.ok(found)
    slotIds = found.slots.map((slot) => slot.id)
    let ids = new Map(found.invitees.map((invitee) => [invitee.email, invitee.id]))
    inviteeOf = (email) => ids.get(email) ?? ''
  })

  after(async () => {
    await own?.close()
  })

  it('saves a vote whole and replaces it with the next one', async () => {
    let first = new Map([
      [slotIds[0]!, 'yes' as const],
      [slotIds[1]!, 'no' as const],
    ])
    assert.equal(
      await meetings.vote({ at: AT, choices: first, inviteeId: inviteeOf(EVA), key }),
      'saved',
    )
    let later = AT.add({ hours: 1 })
    let second = new Map([
      [slotIds[0]!, 'maybe' as const],
      [slotIds[1]!, 'yes' as const],
    ])
    assert.equal(
      await meetings.vote({ at: later, choices: second, inviteeId: inviteeOf(EVA), key }),
      'saved',
    )

    let found = await meetings.find(key, AT)
    assert.ok(found)
    assert.deepEqual(
      found.votes.map((vote) => [vote.slotId, vote.value]).sort(),
      [
        [slotIds[0], 'maybe'],
        [slotIds[1], 'yes'],
      ].sort(),
    )
    let eva = found.invitees.find((invitee) => invitee.email === EVA)
    assert.equal(eva?.votedAt?.toString(), later.toString())
    assert.equal(found.invitees.find((invitee) => invitee.email === JAKUB)?.votedAt, null)
  })

  it('refuses a date or an invitee of another meeting, and a meeting out of Voting', async () => {
    let other = await meetings.create(meeting())
    assert.equal(other.status, 'created')
    if (other.status !== 'created') return
    let otherSlot = (await meetings.find(other.key, AT))?.slots[0]?.id ?? ''
    let otherInvitee =
      (await meetings.find(other.key, AT))?.invitees.find((invitee) => invitee.email === EVA)?.id ??
      ''
    assert.equal(
      await meetings.vote({
        at: AT,
        choices: new Map([[slotIds[0]!, 'yes' as const]]),
        inviteeId: otherInvitee,
        key,
      }),
      'unknown-invitee',
    )
    assert.equal(
      await meetings.vote({
        at: AT,
        choices: new Map([[otherSlot, 'yes' as const]]),
        inviteeId: inviteeOf(EVA),
        key,
      }),
      'unknown-slot',
    )

    await opened!.database.update(meetingsTable, { key }, { state: 'pick' })
    assert.equal(
      await meetings.vote({
        at: AT,
        choices: new Map([[slotIds[0]!, 'yes' as const]]),
        inviteeId: inviteeOf(EVA),
        key,
      }),
      'not-voting',
    )
    assert.equal(await opened!.database.count(votes), 0)
  })

  it('lets a removed date take its votes and keeps who voted', async () => {
    await meetings.vote({
      at: AT,
      choices: new Map([
        [slotIds[0]!, 'yes' as const],
        [slotIds[1]!, 'no' as const],
      ]),
      inviteeId: inviteeOf(EVA),
      key,
    })
    await opened!.database.delete(slots, slotIds[1]!)

    let found = await meetings.find(key, AT)
    assert.deepEqual(
      found?.votes.map((vote) => vote.slotId),
      [slotIds[0]],
    )
    assert.ok(found?.invitees.find((invitee) => invitee.email === EVA)?.votedAt)
  })
})

describe("one person's meetings", () => {
  const MARIE = 'marie.horakova@vednemesicnik.test'
  let own: OpenDatabase | undefined

  beforeEach(async () => {
    await own?.close()
    own = openDatabase(':memory:')
    opened = own
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
  })

  after(async () => {
    await own?.close()
  })

  async function created(overrides: Partial<NewMeeting> = {}): Promise<string> {
    let result = await meetings.create(meeting(overrides))
    assert.equal(result.status, 'created')
    return result.status === 'created' ? result.key : ''
  }

  async function moveTo(key: string, state: MeetingState): Promise<void> {
    await opened!.database.update(meetingsTable, { key }, { state })
  }

  it('lists only the meetings that invite the address, the organiser its own included', async () => {
    let invited = await created({ title: 'Redakční rada' })
    await created({
      invitees: [{ email: MARIE, kind: 'domain', name: 'Marie Horáková', viaGroup: null }],
      organiser: MARIE,
      title: 'Výbor',
    })

    assert.deepEqual(
      (await meetings.current(EVA, AT)).map((summary) => summary.key),
      [invited],
    )
    assert.deepEqual(
      (await meetings.current(JAKUB, AT)).map((summary) => summary.title),
      ['Redakční rada'],
    )
    assert.deepEqual(await meetings.current('petr.svoboda@vednemesicnik.test', AT), [])
  })

  it('counts the dates, the invited, who voted and the dates left without the viewer’s choice', async () => {
    let key = await created({
      slots: [
        Temporal.PlainDateTime.from('2026-12-08T18:00'),
        Temporal.PlainDateTime.from('2026-12-09T18:00'),
      ],
    })
    let found = await meetings.find(key, AT)
    assert.ok(found)
    let eva = found.invitees.find((invitee) => invitee.email === EVA)!.id
    await meetings.vote({
      at: AT,
      choices: new Map(found.slots.map((slot) => [slot.id, 'yes'] as const)),
      inviteeId: eva,
      key,
    })

    let [before] = await meetings.current(JAKUB, AT)
    assert.equal(before?.slots, 2)
    assert.equal(before?.invited, 3)
    assert.equal(before?.voted, 1)
    assert.equal(before?.votedAt, null)
    assert.equal(before?.slotsWithoutVote, 0)
    assert.equal(before?.organiserName, 'Jakub Novák')
    assert.equal(before?.lastSlot?.toString(), '2026-12-09T18:00:00')

    await insertSlots(opened!.database, key, [Temporal.PlainDateTime.from('2026-12-10T18:00')])
    let [after] = await meetings.current(EVA, AT)
    assert.equal(after?.votedAt?.toString(), AT.toString())
    assert.equal(after?.slotsWithoutVote, 1)
    assert.equal(after?.slots, 3)
  })

  it('keeps Voting, PickDate and Confirmed in the overview and Past and Cancelled in the archive', async () => {
    let voting = await created({ deadline: Temporal.PlainDate.from('2026-12-09') })
    let pick = await created({ deadline: Temporal.PlainDate.from('2026-12-03') })
    let confirmed = await created({ deadline: Temporal.PlainDate.from('2026-12-05') })
    let past = await created({ slots: [Temporal.PlainDateTime.from('2026-11-02T18:00')] })
    let cancelled = await created({ slots: [Temporal.PlainDateTime.from('2026-11-20T18:00')] })
    await moveTo(pick, 'pick')
    await moveTo(confirmed, 'confirmed')
    await moveTo(past, 'past')
    await moveTo(cancelled, 'cancelled')

    assert.deepEqual(
      (await meetings.current(EVA, AT)).map((summary) => summary.key),
      [confirmed, voting, pick],
    )
    let archive = await meetings.archive(EVA, { page: 1 }, AT)
    assert.deepEqual(
      archive.rows.map((summary) => summary.key),
      [cancelled, past],
    )
    assert.equal(archive.total, 2)
  })

  it('sorts the archive by the day of the cancellation, not by the dates it had', async () => {
    let cancelled = await created({ slots: [Temporal.PlainDateTime.from('2027-03-01T18:00')] })
    let past = await created({ slots: [Temporal.PlainDateTime.from('2026-12-20T18:00')] })
    let earlier = await created({ slots: [Temporal.PlainDateTime.from('2026-11-02T18:00')] })
    let result = await meetings.cancel({ at: AT, dropping: null, key: cancelled })
    assert.equal(result.status, 'cancelled')
    await moveTo(past, 'past')
    await moveTo(earlier, 'past')

    let { rows } = await meetings.archive(EVA, { page: 1 }, AT)
    assert.deepEqual(
      rows.map((summary) => [summary.key, summary.cancelledAt?.toString() ?? null]),
      [
        [past, null],
        [cancelled, AT.toString()],
        [earlier, null],
      ],
    )
  })

  it('pages the archive by twenty', async () => {
    for (let day = 1; day <= ARCHIVE_PAGE_SIZE + 1; day += 1) {
      /* A day apart, under the daily cap of new meetings. */
      let key = await created({
        at: AT.add({ hours: 24 * day }),
        slots: [Temporal.PlainDateTime.from({ day, hour: 18, month: 11, year: 2026 })],
        title: `Schůzka ${day}`,
      })
      await moveTo(key, 'past')
    }

    let first = await meetings.archive(EVA, { page: 1 }, AT)
    let second = await meetings.archive(EVA, { page: 2 }, AT)
    assert.equal(first.rows.length, ARCHIVE_PAGE_SIZE)
    assert.equal(first.rows[0]?.title, `Schůzka ${ARCHIVE_PAGE_SIZE + 1}`)
    assert.deepEqual(
      second.rows.map((summary) => summary.title),
      ['Schůzka 1'],
    )
    assert.equal(second.total, ARCHIVE_PAGE_SIZE + 1)
  })
})
