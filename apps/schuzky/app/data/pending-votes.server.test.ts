import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createGuestLinkStore, type GuestLinkStore } from './guest-links.server.ts'
import {
  createMeetingStore,
  type Meeting,
  type MeetingStore,
  type VoteValue,
} from './meetings.server.ts'
import { noticesSince } from './notices.server.ts'
import { createOpenLinkStore, type OpenLinkStore } from './open-links.server.ts'
import {
  CONFIRMATIONS_PER_DAY,
  createPendingVoteStore,
  type PendingBallot,
  type PendingVoteStore,
  type SubmitResult,
} from './pending-votes.server.ts'

/*
 * A visitor's vote through the open link: the form's send (`PendingVoteStore`) and the opening
 * of its confirmation link (`GuestLinkStore.confirm`), which only together make a vote.
 */

const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const DOMAIN = 'vednemesicnik.test'
const JAKUB = 'jakub.novak@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'
const KLARA = 'klara.benesova@external.test'
const EVA = 'eva.kralova@vednemesicnik.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let openLinks: OpenLinkStore
let pending: PendingVoteStore
let links: GuestLinkStore

/** A meeting voting on two dates, with its open link and an invited guest. */
async function created(): Promise<{ guestToken: string; linkKey: string; meeting: Meeting }> {
  let result = await meetings.create({
    areVotesVisible: false,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: true,
    invitees: [
      { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
      { email: GUEST, kind: 'guest', name: null, viaGroup: null },
    ],
    organiser: JAKUB,
    place: '',
    slots: [
      Temporal.PlainDateTime.from('2026-12-08T18:00'),
      Temporal.PlainDateTime.from('2026-12-09T18:00'),
    ],
    submissionKey: 'submission-pending',
    title: 'Redakční rada · prosinec',
  })
  if (result.status !== 'created') throw new Error(result.status)
  let meeting = await meetings.find(result.key, AT)
  if (meeting === null || meeting.openLink === null) throw new Error('no meeting')
  let guestToken = result.invitations.find((each) => each.email === GUEST)?.token ?? ''
  return { guestToken, linkKey: meeting.openLink.key, meeting }
}

function ballotOf(meeting: Meeting, email: string, values: VoteValue[] = ['yes', 'no']) {
  let choices = new Map(meeting.slots.map((slot, index) => [slot.id, values[index] ?? 'yes']))
  return { choices, email, name: 'Klára Benešová' } satisfies PendingBallot
}

async function sent(result: Promise<SubmitResult>) {
  let answer = await result
  if (answer.status !== 'sent') throw new Error(answer.status)
  return answer
}

async function rows(query: ReturnType<typeof sql>) {
  return (await opened!.database.exec(query)).rows ?? []
}

async function votesOf(meetingKey: string, email: string): Promise<string[]> {
  let found = await rows(
    sql`SELECT votes.value FROM votes JOIN invitees ON invitees.id = votes.invitee_id
      JOIN slots ON slots.id = votes.slot_id
      WHERE invitees.meeting_key = ${meetingKey} AND invitees.email = ${email}
      ORDER BY slots.starts_at`,
  )
  return found.map((row) => String(row['value']))
}

describe('the open link’s pending votes', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
    openLinks = createOpenLinkStore(opened.database)
    pending = createPendingVoteStore(opened.database)
    links = createGuestLinkStore(opened.database)
  })

  after(async () => {
    await opened?.close()
    opened = undefined
  })

  it('records a row and a notice nobody sees, and spends none of the organiser’s 300', async () => {
    let { linkKey, meeting } = await created()
    let result = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
    )
    assert.match(result.token, /^[A-Za-z0-9_-]{43}$/)

    let found = await meetings.find(meeting.key, AT)
    assert.deepEqual(
      found?.invitees.map((each) => each.email),
      [JAKUB, GUEST],
    )
    assert.equal(found?.votes.length, 0)
    let notice = await rows(
      sql`SELECT invitee_id, kind, status FROM notices WHERE id = ${result.noticeId}`,
    )
    assert.deepEqual(notice, [{ invitee_id: null, kind: 'vote-confirmation', status: 'pending' }])
    let invitations = (
      await rows(sql`SELECT COUNT(*) AS n FROM notices WHERE kind = 'invitation'`)
    )[0]
    assert.equal(
      await noticesSince(opened!.database, JAKUB, AT.subtract({ hours: 1 })),
      Number(invitations?.['n']),
    )

    let row = await pending.find(result.pendingId, meeting.key)
    assert.equal(row?.status, 'waiting')
    assert.equal(row?.email, KLARA)
    assert.deepEqual(
      [...(row?.choices ?? [])].map(([, value]) => value),
      ['yes', 'no'],
    )
  })

  it('refuses a second e-mail to the address within 5 minutes, replaced rows counted', async () => {
    let { linkKey, meeting } = await created()
    let first = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
    )
    let soon = AT.add({ minutes: 2 })
    assert.deepEqual(
      await pending.submit({ at: soon, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
      { freeAt: AT.add({ minutes: 5 }), status: 'address-limit' },
    )
    assert.equal(
      (await pending.resend({ at: soon, id: first.pendingId, meeting }))?.status,
      'address-limit',
    )
    /* Another address is its own count. */
    await sent(pending.submit({ at: soon, ballot: ballotOf(meeting, GUEST), linkKey, meeting }))

    let later = AT.add({ minutes: 5, seconds: 1 })
    let again = await sent(
      pending.resend({ at: later, id: first.pendingId, meeting }) as Promise<SubmitResult>,
    )
    assert.equal((await pending.find(first.pendingId, meeting.key))?.status, 'replaced')
    assert.equal((await pending.find(again.pendingId, meeting.key))?.status, 'waiting')
    /* The replaced row still counts for the next 5 minutes. */
    assert.equal(
      (
        await pending.submit({
          at: later.add({ minutes: 1 }),
          ballot: ballotOf(meeting, KLARA),
          linkKey,
          meeting,
        })
      ).status,
      'address-limit',
    )
  })

  it('replaces the row the browser sent before, for another address', async () => {
    let { linkKey, meeting } = await created()
    let first = await sent(
      pending.submit({
        at: AT,
        ballot: ballotOf(meeting, 'klara@external.test'),
        linkKey,
        meeting,
      }),
    )
    await sent(
      pending.submit({
        at: AT.add({ minutes: 1 }),
        ballot: ballotOf(meeting, KLARA),
        linkKey,
        meeting,
        replacing: first.pendingId,
      }),
    )
    assert.equal((await pending.find(first.pendingId, meeting.key))?.status, 'replaced')
  })

  it('refuses the 101st confirmation of a Prague day for the meeting', async () => {
    let { linkKey, meeting } = await created()
    for (let index = 0; index < CONFIRMATIONS_PER_DAY; index += 1) {
      await sent(
        pending.submit({
          at: AT,
          ballot: ballotOf(meeting, `host-${index}@external.test`),
          linkKey,
          meeting,
        }),
      )
    }
    assert.deepEqual(
      await pending.submit({ at: AT, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
      { status: 'meeting-limit' },
    )
    /* The next Prague day starts at 23:00 UTC in winter. */
    await sent(
      pending.submit({
        at: Temporal.Instant.from('2026-12-01T23:00:00Z'),
        ballot: ballotOf(meeting, KLARA),
        linkKey,
        meeting,
      }),
    )
  })

  it('refuses a link off or replaced, voting over, and a full meeting for every address', async () => {
    let { linkKey, meeting } = await created()
    let ballot = ballotOf(meeting, KLARA)
    await opened!.database.exec(sql`UPDATE meetings SET state = 'pick' WHERE key = ${meeting.key}`)
    assert.deepEqual(await pending.submit({ at: AT, ballot, linkKey, meeting }), {
      ended: { deadline: meeting.deadline, reason: 'voting-over' },
      status: 'ended',
    })
    await opened!.database.exec(
      sql`UPDATE meetings SET state = 'voting' WHERE key = ${meeting.key}`,
    )
    /* The day after the deadline, read as PickDate with nothing written. */
    let dayAfter = Temporal.Instant.from('2026-12-08T09:00:00Z')
    assert.deepEqual(await pending.submit({ at: dayAfter, ballot, linkKey, meeting }), {
      ended: { deadline: meeting.deadline, reason: 'voting-over' },
      status: 'ended',
    })

    for (let index = 2; index < 60; index += 1) {
      let email = `clen-${index}@vednemesicnik.test`
      await opened!.database.exec(sql`INSERT INTO people (email, kind) VALUES (${email}, 'domain')`)
      await opened!.database.exec(
        sql`INSERT INTO invitees (id, meeting_key, email) VALUES (${newRowId()}, ${meeting.key}, ${email})`,
      )
    }
    for (let email of [KLARA, GUEST]) {
      assert.deepEqual(
        await pending.submit({ at: AT, ballot: ballotOf(meeting, email), linkKey, meeting }),
        { ended: { reason: 'full' }, status: 'ended' },
      )
    }

    await openLinks.reissue({ at: AT, meetingKey: meeting.key, replacing: meeting.openLink!.id })
    assert.deepEqual(await pending.submit({ at: AT, ballot, linkKey, meeting }), {
      ended: { reason: 'replaced' },
      status: 'ended',
    })
    let holding = (await meetings.find(meeting.key, AT))!.openLink!
    await openLinks.turnOff({ at: AT, meetingKey: meeting.key, replacing: holding.id })
    assert.deepEqual(await pending.submit({ at: AT, ballot, linkKey: holding.key, meeting }), {
      ended: { reason: 'off' },
      status: 'ended',
    })
  })
})

describe('confirming a pending vote (17f)', () => {
  beforeEach(async () => {
    await opened?.close()
    opened = openDatabase(':memory:')
    await migrateDatabase(opened.database)
    meetings = createMeetingStore(opened.database)
    openLinks = createOpenLinkStore(opened.database)
    pending = createPendingVoteStore(opened.database)
    links = createGuestLinkStore(opened.database)
  })

  after(async () => {
    await opened?.close()
    opened = undefined
  })

  it('makes a new guest an invitee with the vote, and the token their personal link', async () => {
    let { linkKey, meeting } = await created()
    let { pendingId, token } = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
    )
    let later = AT.add({ hours: 1 })
    assert.deepEqual(await links.confirm({ at: later, domain: DOMAIN, meeting, token }), {
      email: KLARA,
      kind: 'guest',
      status: 'recorded',
    })
    let found = (await meetings.find(meeting.key, AT))!
    let klara = found.invitees.find((each) => each.email === KLARA)
    assert.equal(klara?.arrivedVia, 'open-link')
    assert.equal(klara?.kind, 'guest')
    assert.equal(klara?.name, 'Klára Benešová')
    assert.deepEqual(klara?.votedAt, later)
    assert.deepEqual(await votesOf(meeting.key, KLARA), ['yes', 'no'])
    assert.equal((await links.resolve(found, token, later)).status, 'open')

    /* A second click, after the vote changed: nothing written again. */
    await meetings.vote({
      at: later,
      choices: new Map(found.slots.map((slot) => [slot.id, 'maybe'])),
      inviteeId: klara!.id,
      key: meeting.key,
    })
    assert.deepEqual(await links.confirm({ at: later, domain: DOMAIN, meeting, token }), {
      status: 'none',
    })
    assert.deepEqual(await votesOf(meeting.key, KLARA), ['maybe', 'maybe'])
    /* _Poslat znovu_ on a card left open elsewhere mails nothing. */
    assert.equal(
      await pending.resend({ at: later.add({ hours: 1 }), id: pendingId, meeting }),
      null,
    )
  })

  it('replaces an invited guest’s vote, keeps their name and their earlier link', async () => {
    let { guestToken, linkKey, meeting } = await created()
    await opened!.database.exec(sql`UPDATE people SET name = 'Ondra' WHERE email = ${GUEST}`)
    let { token } = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, GUEST, ['no', 'no']), linkKey, meeting }),
    )
    assert.equal(
      (await links.confirm({ at: AT, domain: DOMAIN, meeting, token })).status,
      'recorded',
    )
    let found = (await meetings.find(meeting.key, AT))!
    assert.equal(found.invitees.length, 2)
    assert.equal(found.invitees.find((each) => each.email === GUEST)?.name, 'Ondra')
    assert.equal(found.invitees.find((each) => each.email === GUEST)?.arrivedVia, 'invitation')
    assert.deepEqual(await votesOf(meeting.key, GUEST), ['no', 'no'])
    assert.equal((await links.resolve(found, guestToken, AT)).status, 'open')
    assert.equal((await links.resolve(found, token, AT)).status, 'open')
  })

  it('gives an invited guest without a name the typed one', async () => {
    let { linkKey, meeting } = await created()
    let { token } = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, GUEST), linkKey, meeting }),
    )
    await links.confirm({ at: AT, domain: DOMAIN, meeting, token })
    let found = (await meetings.find(meeting.key, AT))!
    assert.equal(found.invitees.find((each) => each.email === GUEST)?.name, 'Klára Benešová')
  })

  it('makes a domain address a member invitee, and answers a second click without writing', async () => {
    let { linkKey, meeting } = await created()
    let { token } = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, EVA), linkKey, meeting }),
    )
    assert.deepEqual(await links.confirm({ at: AT, domain: DOMAIN, meeting, token }), {
      email: EVA,
      kind: 'domain',
      status: 'recorded',
    })
    let found = (await meetings.find(meeting.key, AT))!
    assert.equal(found.invitees.find((each) => each.email === EVA)?.kind, 'domain')
    assert.equal((await links.resolve(found, token, AT)).status, 'unknown')
    assert.deepEqual(await links.confirm({ at: AT, domain: DOMAIN, meeting, token }), {
      email: EVA,
      status: 'domain-again',
    })
  })

  it('records nothing for a replaced row, a link off or replaced, voting over, or a full meeting', async () => {
    let { linkKey, meeting } = await created()
    let first = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
    )
    let second = await sent(
      pending.submit({
        at: AT.add({ minutes: 6 }),
        ballot: ballotOf(meeting, KLARA),
        linkKey,
        meeting,
      }),
    )
    assert.deepEqual(await links.confirm({ at: AT, domain: DOMAIN, meeting, token: first.token }), {
      status: 'replaced',
    })

    await opened!.database.exec(
      sql`UPDATE meetings SET state = 'cancelled' WHERE key = ${meeting.key}`,
    )
    assert.deepEqual(
      await links.confirm({ at: AT, domain: DOMAIN, meeting, token: second.token }),
      {
        ended: { reason: 'cancelled' },
        status: 'refused',
      },
    )
    await opened!.database.exec(
      sql`UPDATE meetings SET state = 'voting' WHERE key = ${meeting.key}`,
    )

    for (let index = 2; index < 60; index += 1) {
      let email = `clen-${index}@vednemesicnik.test`
      await opened!.database.exec(sql`INSERT INTO people (email, kind) VALUES (${email}, 'domain')`)
      await opened!.database.exec(
        sql`INSERT INTO invitees (id, meeting_key, email) VALUES (${newRowId()}, ${meeting.key}, ${email})`,
      )
    }
    assert.deepEqual(
      await links.confirm({ at: AT, domain: DOMAIN, meeting, token: second.token }),
      {
        ended: { reason: 'full' },
        status: 'refused',
      },
    )
    await opened!.database.exec(sql`DELETE FROM invitees WHERE email LIKE 'clen-%'`)
    await openLinks.turnOff({ at: AT, meetingKey: meeting.key, replacing: meeting.openLink!.id })
    assert.deepEqual(
      await links.confirm({ at: AT, domain: DOMAIN, meeting, token: second.token }),
      {
        ended: { reason: 'off' },
        status: 'refused',
      },
    )
    assert.equal(
      (await meetings.find(meeting.key, AT))!.invitees.some((each) => each.email === KLARA),
      false,
    )
  })

  it('lets an invited address through a full meeting', async () => {
    let { linkKey, meeting } = await created()
    let { token } = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, GUEST), linkKey, meeting }),
    )
    for (let index = 2; index < 60; index += 1) {
      let email = `clen-${index}@vednemesicnik.test`
      await opened!.database.exec(sql`INSERT INTO people (email, kind) VALUES (${email}, 'domain')`)
      await opened!.database.exec(
        sql`INSERT INTO invitees (id, meeting_key, email) VALUES (${newRowId()}, ${meeting.key}, ${email})`,
      )
    }
    assert.equal(
      (await links.confirm({ at: AT, domain: DOMAIN, meeting, token })).status,
      'recorded',
    )
  })

  it('skips a date removed since the send, and adds nobody back by a row confirmed before', async () => {
    let { linkKey, meeting } = await created()
    let { token } = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
    )
    await opened!.database.exec(sql`DELETE FROM slots WHERE id = ${meeting.slots[0]!.id}`)
    await links.confirm({ at: AT, domain: DOMAIN, meeting, token })
    assert.deepEqual(await votesOf(meeting.key, KLARA), ['no'])

    await opened!.database.exec(
      sql`DELETE FROM invitees WHERE meeting_key = ${meeting.key} AND email = ${KLARA}`,
    )
    assert.deepEqual(await links.confirm({ at: AT, domain: DOMAIN, meeting, token }), {
      status: 'none',
    })
    assert.equal((await links.resolve(meeting, token, AT)).status, 'unknown')
  })

  it('knows nothing of somebody removed, whose row’s id goes to nobody else', async () => {
    let { linkKey, meeting } = await created()
    for (let email of [KLARA, EVA]) {
      let { pendingId, token } = await sent(
        pending.submit({ at: AT, ballot: ballotOf(meeting, email), linkKey, meeting }),
      )
      let opening = { at: AT, domain: DOMAIN, meeting, token }
      assert.equal((await links.confirm(opening)).status, 'recorded')
      let found = (await meetings.find(meeting.key, AT))!
      let inviteeId = found.invitees.find((each) => each.email === email)!.id
      assert.equal(await meetings.removeJoined({ at: AT, inviteeId, key: meeting.key }), 'removed')

      assert.deepEqual(await rows(sql`SELECT id FROM pending_votes WHERE email = ${email}`), [])
      assert.deepEqual(await links.confirm(opening), { status: 'none' })
      assert.equal((await links.resolve(meeting, token, AT)).status, 'unknown')

      /* The removed person's browser still holds the id (`17e`). */
      let stranger = `host-${email}`
      await sent(pending.submit({ at: AT, ballot: ballotOf(meeting, stranger), linkKey, meeting }))
      assert.equal(await pending.find(pendingId, meeting.key), null)
      assert.equal(await pending.resend({ at: AT, id: pendingId, meeting }), null)
    }
  })

  it('writes no vote once every date it was for is gone, and lets the person in', async () => {
    let { linkKey, meeting } = await created()
    let result = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
    )
    await opened!.database.exec(sql`DELETE FROM slots WHERE meeting_key = ${meeting.key}`)
    let opening = { at: AT, domain: DOMAIN, meeting, token: result.token }
    assert.deepEqual(await links.confirm(opening), {
      email: KLARA,
      kind: 'guest',
      status: 'dates-gone',
    })

    let found = (await meetings.find(meeting.key, AT))!
    assert.equal(found.invitees.find((each) => each.email === KLARA)?.votedAt, null)
    assert.equal((await links.resolve(found, result.token, AT)).status, 'open')
    assert.deepEqual(await links.confirm(opening), { status: 'none' })
  })

  it('leaves an earlier vote as it was when every date of the new one is gone', async () => {
    let { linkKey, meeting } = await created()
    let [first, second] = meeting.slots
    let guest = meeting.invitees.find((each) => each.email === GUEST)!
    await meetings.vote({
      at: AT,
      choices: new Map([[first!.id, 'maybe']]),
      inviteeId: guest.id,
      key: meeting.key,
    })
    let ballot = { choices: new Map([[second!.id, 'yes' as const]]), email: GUEST, name: 'Ondra' }
    let result = await sent(pending.submit({ at: AT, ballot, linkKey, meeting }))
    await opened!.database.exec(sql`DELETE FROM slots WHERE id = ${second!.id}`)

    let later = AT.add({ hours: 1 })
    let opening = { at: later, domain: DOMAIN, meeting, token: result.token }
    assert.equal((await links.confirm(opening)).status, 'vote-stands')
    assert.deepEqual(await votesOf(meeting.key, GUEST), ['maybe'])
    let found = (await meetings.find(meeting.key, AT))!
    assert.equal(
      found.invitees.find((each) => each.email === GUEST)?.votedAt?.toString(),
      AT.toString(),
    )
  })

  it('confirms once when two openings race', async () => {
    let { linkKey, meeting } = await created()
    let { token } = await sent(
      pending.submit({ at: AT, ballot: ballotOf(meeting, KLARA), linkKey, meeting }),
    )
    let answers = await Promise.all([
      links.confirm({ at: AT, domain: DOMAIN, meeting, token }),
      links.confirm({ at: AT, domain: DOMAIN, meeting, token }),
    ])
    assert.deepEqual(
      answers.map((answer) => answer.status),
      ['recorded', 'none'],
    )
  })
})
