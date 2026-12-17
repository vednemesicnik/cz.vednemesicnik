import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { sql } from 'remix/data-table'
import { after, beforeEach, describe, it } from 'remix/test'

import { migrateDatabase, type OpenDatabase, openDatabase } from '../data/database.server.ts'
import { createMeetingStore, type MeetingStore, NOTICES_PER_DAY } from '../data/meetings.server.ts'
import { createFakeNotices, type FakeNotices } from '../mail/fake-notices.server.ts'
import { createReminders } from './reminders.server.ts'

const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const LENKA = 'lenka.svobodova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'
const ORIGIN = 'https://schuzky.vednemesicnik.test'

/* Voting runs from 1 to 7 December; the dates are on 8 and 14 December, the last until 19:30. */
const CREATED = Temporal.Instant.from('2026-12-01T09:00:00Z')

let opened: OpenDatabase | undefined
let meetings: MeetingStore
let notices: FakeNotices
let errors: unknown[]
let key: string
let remind: ReturnType<typeof createReminders>

async function created(title = 'Redakční rada · prosinec'): Promise<string> {
  let result = await meetings.create({
    areVotesVisible: true,
    at: CREATED,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    hasOpenLink: false,
    invitees: [JAKUB, EVA, LENKA, GUEST].map((email) => ({
      email,
      kind: email === GUEST ? ('guest' as const) : ('domain' as const),
      name: null,
      viaGroup: null,
    })),
    organiser: JAKUB,
    place: '',
    slots: ['2026-12-08T18:00', '2026-12-14T18:00'].map((start) =>
      Temporal.PlainDateTime.from(start),
    ),
    submissionKey: `submission-${title}`,
    title,
  })
  if (result.status !== 'created') throw new Error(result.status)
  return result.key
}

/** 8:00 in Prague on a day of December, or another time of it. */
function on(day: number, time = '08:00'): Temporal.Instant {
  return Temporal.PlainDateTime.from(`2026-12-${String(day).padStart(2, '0')}T${time}`)
    .toZonedDateTime('Europe/Prague')
    .toInstant()
}

/** Runs the job and answers what the line took during it, as `kind address`. */
async function run(at: Temporal.Instant): Promise<{ error: string | null; sent: string[] }> {
  let before = notices.outbox.length
  let { error } = await remind(at)
  return { error, sent: notices.outbox.slice(before).map(({ kind, to }) => `${kind} ${to}`) }
}

async function execute(statement: ReturnType<typeof sql>): Promise<void> {
  await opened!.database.exec(statement)
}

async function vote(email: string): Promise<void> {
  let meeting = await meetings.find(key, CREATED)
  let inviteeId = meeting!.invitees.find((invitee) => invitee.email === email)!.id
  let choices = new Map(meeting!.slots.map((slot) => [slot.id, 'yes' as const]))
  assert.equal(await meetings.vote({ at: CREATED, choices, inviteeId, key }), 'saved')
}

beforeEach(async () => {
  await opened?.close()
  opened = openDatabase(':memory:')
  await migrateDatabase(opened.database)
  meetings = createMeetingStore(opened.database)
  notices = createFakeNotices()
  errors = []
  remind = createReminders({
    database: opened.database,
    origin: ORIGIN,
    reportError: (error) => errors.push(error),
    sendNotice: notices.send,
  })
  key = await created()
})

after(async () => {
  await opened?.close()
  opened = undefined
})

const TO_VOTERS = [`reminder ${EVA}`, `reminder ${LENKA}`, `reminder ${GUEST}`]
const PICK = `pick-date ${JAKUB}`
const WARNING = `cancellation-warning ${JAKUB}`

describe('reminding of a vote that ends', () => {
  it('writes once, the day before, to everybody without a vote but the organiser', async () => {
    await vote(LENKA)
    assert.deepEqual((await run(on(5))).sent, [])
    assert.deepEqual((await run(on(6))).sent, [`reminder ${EVA}`, `reminder ${GUEST}`])
    assert.deepEqual((await run(on(6, '08:20'))).sent, [])
    assert.deepEqual((await run(on(7))).sent, [])
    let guest = notices.outbox.find((notice) => notice.to === GUEST)
    assert.match(guest?.link ?? '', new RegExp(`^${ORIGIN}/m/${key}/i/`))
  })

  it('still writes late on that day', async () => {
    assert.deepEqual((await run(on(6, '22:00'))).sent, TO_VOTERS)
  })

  it('leaves out who was reminded by hand in the last 24 hours', async () => {
    let byHand = await meetings.remind({ at: on(5, '20:00'), key })
    assert.equal(byHand.status, 'written')
    await execute(sql`UPDATE notices SET status = 'sent' WHERE kind = 'reminder'`)
    assert.deepEqual((await run(on(6))).sent, [])
  })

  it('sends an e-mail nobody confirmed again under the same key', async () => {
    notices.setMode('fails')
    let failed = await remind(on(6))
    assert.equal(failed.error, 'E-mails not confirmed: 3')
    assert.equal(failed.summary, '{"skippedMeetings":0,"unconfirmed":3}')
    let written = await opened!.database.exec(
      sql`SELECT mail_key FROM notices WHERE kind = 'reminder' ORDER BY rowid`,
    )
    let keys = (written.rows ?? []).map((row) => String(row['mail_key']))

    notices.setMode('answers')
    let again = await run(on(6, '08:01'))
    assert.deepEqual(again, { error: null, sent: TO_VOTERS })
    assert.deepEqual(
      notices.outbox.map((notice) => notice.idempotencyKey),
      keys,
    )
    assert.deepEqual((await run(on(6, '08:02'))).sent, [])
  })

  it('finishes a run that was cut off, once what it left cannot be on its way', async () => {
    await remind(on(6))
    await execute(
      sql`UPDATE notices SET status = 'pending'
        WHERE kind = 'reminder' AND invitee_id IN (SELECT id FROM invitees WHERE email = ${GUEST})`,
    )
    /* Until then the run says of it that it is not confirmed. */
    assert.deepEqual(await run(on(6, '08:14')), { error: 'E-mails not confirmed: 1', sent: [] })
    /* It had arrived, so the mail service knows its key: confirmed now, and mailed to nobody. */
    assert.deepEqual(await run(on(6, '08:15')), { error: null, sent: [] })
    let left = await opened!.database.exec(
      sql`SELECT id FROM notices WHERE kind = 'reminder' AND status <> 'sent'`,
    )
    assert.equal(left.rows?.length, 0)
  })

  it('sends again an e-mail already counted in a day that is over the cap', async () => {
    notices.setMode('fails')
    await remind(on(6))
    notices.setMode('answers')
    await execute(
      sql`WITH RECURSIVE counted (n) AS (
          SELECT 1 UNION ALL SELECT n + 1 FROM counted WHERE n < ${NOTICES_PER_DAY}
        )
        INSERT INTO notices (id, mail_key, meeting_key, invitee_id, organiser_email, kind, status, created_at)
        SELECT 'c' || substr(lower(hex(randomblob(12))), 1, 23), 'c' || substr(lower(hex(randomblob(12))), 1, 23), ${key}, (SELECT id FROM invitees WHERE meeting_key = ${key} LIMIT 1), ${JAKUB},
          'cancellation', 'sent', ${on(6, '09:00').toString({ smallestUnit: 'millisecond' })}
        FROM counted`,
    )
    assert.deepEqual(await run(on(6, '10:00')), { error: null, sent: TO_VOTERS })
  })

  it('reminds nobody of a meeting that would pass the daily cap, and goes on to the next', async (t) => {
    t.mock.method(console, 'error', () => {})
    let other = await created('Výbor · prosinec')
    /* The organiser of the first one alone has spent the day. */
    await execute(sql`UPDATE meetings SET organiser_email = ${EVA} WHERE key = ${other}`)
    await execute(
      sql`WITH RECURSIVE counted (n) AS (
          SELECT 1 UNION ALL SELECT n + 1 FROM counted WHERE n < ${NOTICES_PER_DAY - 2}
        )
        INSERT INTO notices (id, mail_key, meeting_key, invitee_id, organiser_email, kind, status, created_at)
        SELECT 'c' || substr(lower(hex(randomblob(12))), 1, 23), 'c' || substr(lower(hex(randomblob(12))), 1, 23), ${key}, (SELECT id FROM invitees WHERE meeting_key = ${key} LIMIT 1), ${JAKUB},
          'link-again', 'sent', ${on(6, '07:00').toString({ smallestUnit: 'millisecond' })}
        FROM counted`,
    )
    let { error, sent } = await run(on(6))
    assert.equal(error, 'Meetings not reminded: 1')
    assert.equal(errors.length, 1)
    assert.deepEqual(sent, [`reminder ${JAKUB}`, `reminder ${LENKA}`, `reminder ${GUEST}`])
    assert.ok(notices.outbox.every((notice) => notice.meeting.key === other))
  })
})

describe('asking the organiser to choose a date', () => {
  it('writes on the first morning and every 2 days while a date is to come', async () => {
    let sentOn: number[] = []
    for (let day = 7; day <= 27; day += 1) {
      let { sent } = await run(on(day))
      if (sent.includes(PICK)) sentOn.push(day)
      assert.deepEqual((await run(on(day, '08:30'))).sent, [])
    }
    assert.deepEqual(sentOn, [8, 10, 12, 14])
    let dates = notices.outbox.map((notice) => notice.kind === 'pick-date' && notice.dates)
    assert.deepEqual(dates[0], [
      { end: '2026-12-08T19:30', start: '2026-12-08T18:00' },
      { end: '2026-12-14T19:30', start: '2026-12-14T18:00' },
    ])
    assert.deepEqual(dates.at(-1), [{ end: '2026-12-14T19:30', start: '2026-12-14T18:00' }])
  })

  it('starts over after the vote was extended', async () => {
    assert.deepEqual((await run(on(8))).sent, [PICK])
    let deadline = Temporal.PlainDate.from('2026-12-08')
    await meetings.extend({ at: on(8, '09:00'), deadline, key })
    assert.deepEqual((await run(on(9))).sent, [PICK])
  })

  it('writes to nobody once the meeting is cancelled', async () => {
    await meetings.cancel({ at: on(8, '07:00'), dropping: null, key })
    assert.deepEqual((await run(on(8))).sent, [])
  })
})

describe('warning the organiser of the cancellation', () => {
  it('writes once, 14 days after the last date, with the day it is cancelled', async () => {
    assert.deepEqual((await run(on(27))).sent, [])
    assert.deepEqual((await run(on(28))).sent, [WARNING])
    let warning = notices.outbox.at(-1)
    assert.equal(warning?.kind === 'cancellation-warning' && warning.cancelsOn, '2026-12-29')
    assert.equal(warning?.link, `${ORIGIN}/m/${key}`)
    assert.deepEqual((await run(on(28, '09:00'))).sent, [])
    assert.deepEqual((await run(on(29))).sent, [])
  })

  it('names the next night when the app was down on that day', async () => {
    assert.deepEqual((await run(on(30))).sent, [WARNING])
    let warning = notices.outbox.at(-1)
    assert.equal(warning?.kind === 'cancellation-warning' && warning.cancelsOn, '2026-12-31')
  })
})
