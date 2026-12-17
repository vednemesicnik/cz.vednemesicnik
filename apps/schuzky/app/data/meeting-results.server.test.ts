import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from './database.server.ts'
import { createGuestLinkStore } from './guest-links.server.ts'
import {
  createMeetingStore,
  hashToken,
  type MeetingStore,
  type NewMeeting,
  NOTICES_PER_DAY,
} from './meetings.server.ts'
import { stamp } from '../domain/time.ts'
import { createOpenLinkStore } from './open-links.server.ts'

/* 1 December in Prague; voting ends on 7 December, the dates are on 8 and 15 December. */
const AT = Temporal.Instant.from('2026-12-01T09:00:00Z')
const AFTER = Temporal.Instant.from('2026-12-08T09:00:00Z')
const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const KAREL = 'karel.cerny@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let counter = 0

async function created(overrides: Partial<NewMeeting> = {}): Promise<string> {
  counter += 1
  let result = await meetings.create({
    areVotesVisible: true,
    at: AT,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [
      { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
      { email: EVA, kind: 'domain', name: 'Eva Králová', viaGroup: null },
      { email: GUEST, kind: 'guest', name: null, viaGroup: null },
    ],
    organiser: JAKUB,
    place: '',
    slots: [
      Temporal.PlainDateTime.from('2026-12-08T18:00'),
      Temporal.PlainDateTime.from('2026-12-15T18:00'),
    ],
    submissionKey: `submission-${counter}-abcdefgh`,
    title: 'Schůze výboru',
    ...overrides,
  })
  assert.equal(result.status, 'created')
  return result.status === 'created' ? result.key : ''
}

async function inviteeId(key: string, email: string): Promise<string> {
  let found = (await meetings.find(key, AT))!
  return found.invitees.find((invitee) => invitee.email === email)!.id
}

async function count(query: ReturnType<typeof sql>): Promise<number> {
  let found = await opened!.database.exec(query)
  return Number(found.rows?.[0]?.['n'] ?? 0)
}

/** A database of its own for every test of the enclosing `describe`. */
function withDatabase(): void {
  let own: OpenDatabase | undefined
  beforeEach(async () => {
    await own?.close()
    own = openDatabase(':memory:')
    opened = own
    await migrateDatabase(own.database)
    meetings = createMeetingStore(own.database)
  })
  after(async () => {
    await own?.close()
  })
}

describe('the organiser’s results', () => {
  describe('extend', () => {
    withDatabase()

    it('opens voting again from PickDate with a new deadline, the votes kept', async () => {
      let key = await created()
      let found = (await meetings.find(key, AT))!
      let eva = await inviteeId(key, EVA)
      await meetings.vote({
        at: AT,
        choices: new Map([[found.slots[0]!.id, 'yes']]),
        inviteeId: eva,
        key,
      })

      let deadline = Temporal.PlainDate.from('2026-12-10')
      assert.equal(await meetings.extend({ at: AFTER, deadline, key }), 'extended')
      let extended = (await meetings.find(key, AFTER))!
      assert.equal(extended.state, 'voting')
      assert.deepEqual(extended.deadline, deadline)
      assert.equal(extended.votes.length, 1)
    })

    it('refuses while the meeting is still voting', async () => {
      let key = await created()
      let deadline = Temporal.PlainDate.from('2026-12-06')
      assert.equal(await meetings.extend({ at: AT, deadline, key }), 'not-pick')
      assert.deepEqual((await meetings.find(key, AT))!.deadline.toString(), '2026-12-07')
    })
  })

  describe('remind', () => {
    withDatabase()

    it('writes one reminder for each invitee without a vote, the organiser left out', async () => {
      let key = await created()
      let result = await meetings.remind({ at: AT, key })
      assert.equal(result.status, 'written')
      if (result.status !== 'written') return
      assert.deepEqual(
        result.reminders.map((reminder) => [reminder.email, reminder.isGuest]),
        [
          [EVA, false],
          [GUEST, true],
        ],
      )
      assert.equal(result.reminders[0]!.token, null)
      assert.equal(
        await count(
          sql`SELECT COUNT(*) AS n FROM notices WHERE kind = 'reminder' AND status = 'pending'`,
        ),
        2,
      )
    })

    it('leaves out who has voted, and has nobody once everybody but the organiser has', async () => {
      let key = await created()
      let found = (await meetings.find(key, AT))!
      let choices = new Map([[found.slots[0]!.id, 'yes' as const]])
      await meetings.vote({ at: AT, choices, inviteeId: await inviteeId(key, EVA), key })
      let one = await meetings.remind({ at: AT, key })
      assert.deepEqual(
        one.status === 'written' ? one.reminders.map((reminder) => reminder.email) : [],
        [GUEST],
      )

      let other = await created()
      let otherFound = (await meetings.find(other, AT))!
      let otherChoices = new Map([[otherFound.slots[0]!.id, 'no' as const]])
      for (let email of [EVA, GUEST]) {
        let id = otherFound.invitees.find((invitee) => invitee.email === email)!.id
        await meetings.vote({ at: AT, choices: otherChoices, inviteeId: id, key: other })
      }
      assert.deepEqual(await meetings.remind({ at: AT, key: other }), { status: 'nobody' })
    })

    it('refuses a second reminder within 24 hours, and says when the next may go', async () => {
      let key = await created()
      assert.equal((await meetings.remind({ at: AT, key })).status, 'written')
      assert.deepEqual(await meetings.remind({ at: AT.add({ hours: 23 }), key }), {
        lastAt: AT,
        status: 'too-soon',
      })
      assert.deepEqual(await meetings.reminderState({ at: AT.add({ minutes: 1 }), key }), {
        lastAt: AT,
        remaining: NOTICES_PER_DAY - 4,
      })
      assert.equal((await meetings.remind({ at: AT.add({ hours: 24 }), key })).status, 'written')
    })

    it('starts the 24 hours after a reminder that reached somebody, never after one lost whole', async () => {
      let key = await created()
      let first = await meetings.remind({ at: AT, key })
      assert.equal(first.status, 'written')
      if (first.status !== 'written') return
      for (let reminder of first.reminders) {
        await opened!.database.exec(
          sql`UPDATE notices SET status = 'failed' WHERE id = ${reminder.noticeId}`,
        )
      }
      assert.deepEqual(await meetings.reminderState({ at: AT, key }), {
        lastAt: null,
        remaining: NOTICES_PER_DAY - 4,
      })
      let second = await meetings.remind({ at: AT.add({ minutes: 5 }), key })
      assert.equal(second.status, 'written')
      if (second.status !== 'written') return
      await opened!.database.exec(
        sql`UPDATE notices SET status = 'failed' WHERE id = ${second.reminders[0]!.noticeId}`,
      )
      assert.equal((await meetings.remind({ at: AT.add({ hours: 1 }), key })).status, 'too-soon')
    })

    it('refuses after the deadline', async () => {
      let key = await created()
      assert.deepEqual(await meetings.remind({ at: AFTER, key }), { status: 'not-voting' })
    })

    it('counts the reminders in the organiser’s 300 e-mails a day', async () => {
      let key = await created()
      let eva = await inviteeId(key, EVA)
      for (let index = 0; index < NOTICES_PER_DAY - 3; index += 1) {
        await opened!.database.exec(
          sql`INSERT INTO notices (id, mail_key, meeting_key, invitee_id, organiser_email, kind, status,
              created_at)
            VALUES (${newRowId()}, ${newRowId()}, ${key}, ${eva}, ${JAKUB}, 'link-again', 'sent', ${stamp(AT)})`,
        )
      }
      /* Two invitations and 297 more leave one e-mail of 300 for two reminders. */
      assert.deepEqual(await meetings.remind({ at: AT.add({ minutes: 1 }), key }), {
        recipients: 2,
        remaining: 1,
        status: 'notice-cap',
      })
    })

    it('gives a guest a new link that opens the meeting while the invitation’s still holds', async () => {
      let invited = await meetings.create({
        areVotesVisible: true,
        at: AT,
        deadline: Temporal.PlainDate.from('2026-12-07'),
        description: '',
        durationMinutes: 90,
        hasMeet: false,
        hasOpenLink: false,
        invitees: [
          { email: JAKUB, kind: 'domain', name: 'Jakub Novák', viaGroup: null },
          { email: GUEST, kind: 'guest', name: null, viaGroup: null },
        ],
        organiser: JAKUB,
        place: '',
        slots: [Temporal.PlainDateTime.from('2026-12-08T18:00')],
        submissionKey: 'submission-guest-reminder',
        title: 'Schůze výboru',
      })
      if (invited.status !== 'created') throw new Error(invited.status)
      let first = invited.invitations[0]!.token!
      let result = await meetings.remind({ at: AT, key: invited.key })
      if (result.status !== 'written') throw new Error(result.status)
      let second = result.reminders[0]!.token!
      assert.notEqual(second, first)

      let links = createGuestLinkStore(opened!.database)
      let meeting = (await meetings.find(invited.key, AT))!
      assert.equal((await links.resolve(meeting, first, AT)).status, 'open')
      assert.equal((await links.resolve(meeting, second, AT)).status, 'open')
      assert.equal(
        await count(
          sql`SELECT COUNT(*) AS n FROM guest_links WHERE token_hash = ${hashToken(second)}`,
        ),
        1,
      )
    })
  })

  describe('removeJoined', () => {
    withDatabase()

    async function joined(): Promise<{ karel: string; key: string; linkId: string }> {
      let key = await created({ hasOpenLink: true })
      let link = (await meetings.find(key, AT))!.openLink!
      let openLinks = createOpenLinkStore(opened!.database)
      assert.equal(
        await openLinks.join({
          at: AT,
          email: KAREL,
          key: link.key,
          meetingKey: key,
          name: 'Karel Černý',
        }),
        'joined',
      )
      return { karel: await inviteeId(key, KAREL), key, linkId: link.id }
    }

    it('removes somebody who came through the open link with all their pending votes there', async () => {
      let { karel, key, linkId } = await joined()
      let otherKey = await created({ hasOpenLink: true })
      let otherLinkId = (await meetings.find(otherKey, AT))!.openLink!.id
      let moment = stamp(AT)
      let add = (
        tokenHash: string,
        row: { confirmed?: string; email?: string; link?: string; replaced?: string } = {},
      ) =>
        opened!.database.exec(
          sql`INSERT INTO pending_votes (id, open_link_id, email, name, choices, token_hash, created_at,
              replaced_at, confirmed_at)
            VALUES (${newRowId()}, ${row.link ?? linkId}, ${row.email ?? KAREL}, 'Karel', '{}', ${tokenHash},
              ${moment}, ${row.replaced ?? null}, ${row.confirmed ?? null})`,
        )
      await add('confirmed', { confirmed: moment })
      await add('replaced', { replaced: moment })
      await add('waiting')
      await add('somebody-else', { confirmed: moment, email: GUEST })
      await add('other-meeting', { confirmed: moment, link: otherLinkId })

      assert.equal(await meetings.removeJoined({ at: AT, inviteeId: karel, key }), 'removed')
      let found = (await meetings.find(key, AT))!
      assert.equal(
        found.invitees.some((invitee) => invitee.email === KAREL),
        false,
      )
      let left = await opened!.database.exec(
        sql`SELECT token_hash FROM pending_votes ORDER BY token_hash`,
      )
      assert.deepEqual(
        (left.rows ?? []).map((row) => row['token_hash']),
        ['other-meeting', 'somebody-else'],
      )
    })

    it('refuses an invited row, and anybody once voting is over', async () => {
      let { karel, key } = await joined()
      let eva = await inviteeId(key, EVA)
      assert.equal(await meetings.removeJoined({ at: AT, inviteeId: eva, key }), 'not-joined')
      assert.equal(await meetings.removeJoined({ at: AFTER, inviteeId: karel, key }), 'not-voting')
      assert.equal((await meetings.find(key, AT))!.invitees.length, 4)
    })
  })
})
