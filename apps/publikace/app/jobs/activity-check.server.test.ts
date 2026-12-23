import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { MailMessage, MailResult } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { readActivityLink } from '../auth/activity-link.server.ts'
import { type ActivityCheckStore, createActivityCheckStore } from '../data/activity-check.server.ts'
import {
  type ActivityRoundStore,
  createActivityRoundStore,
} from '../data/activity-rounds.server.ts'
import { createEnrolmentStore } from '../data/enrolments.server.ts'
import { createRosterRoleStore } from '../data/roster-roles.server.ts'
import { changeState, insertPerson } from '../data/roster-people.server.ts'
import {
  activityNotices,
  activityRounds,
  rosterEmails,
  rosterPeople,
  rosterRoles,
} from '../data/schema.generated.ts'
import { createSuggestionStore } from '../data/suggestions.server.ts'
import type { ActivityAnswer } from '../domain/activity-answer.ts'
import { type ActivityRun, readActivityRun } from '../domain/activity-check.ts'
import { createTestApp, seedArticle, seedIssue, type TestApp } from '../test-app.server.ts'
import { createActivityCheck } from './activity-check.server.ts'

const SECRET = 'the-activity-secret-of-the-test-0000'
const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
const EVA = 'eva@external.test'
const JAN = 'jan@external.test'

let app: TestApp
let checks: ActivityCheckStore
let rounds: ActivityRoundStore
/** What the mail service answers, by address; `ok` for the others. */
let failures: Map<string, string>
let mail: MailMessage[]

/** Nine in the morning in Prague. */
function morning(date: string): Temporal.Instant {
  return Temporal.PlainDate.from(date)
    .toZonedDateTime({ plainTime: '09:00', timeZone: 'Europe/Prague' })
    .toInstant()
}

async function answerMail(message: MailMessage): Promise<MailResult> {
  mail.push(message)
  let error = failures.get(message.to)
  return error === undefined ? { ok: true } : { error, ok: false }
}

/** The run of one morning: what it did, and whom it wrote to. */
async function run(
  date: string,
  { mailer = answerMail, store = checks } = {},
): Promise<{ error: string | null; sent: string[] } & ActivityRun> {
  let before = mail.length
  let work = createActivityCheck({
    checks: store,
    domain: 'vednemesicnik.test',
    linkSecret: SECRET,
    mailer,
    origin: 'https://publikace.vednemesicnik.test',
  })
  let { error, summary } = await work(morning(date))
  let steps = new Map(
    (await app.database.findMany(activityNotices)).map(({ id, step }) => [id, step]),
  )
  return {
    error,
    sent: mail
      .slice(before)
      .map(({ idempotencyKey, to }) => `${steps.get(idempotencyKey)} ${to}`)
      .toSorted(),
    ...readActivityRun(summary)!,
  }
}

async function sentOn(date: string): Promise<string[]> {
  return (await run(date)).sent
}

async function addPerson(name: string, emails: string[], cameAt = '2025-09-01'): Promise<string> {
  return insertPerson(app.database, {
    at: morning(cameAt),
    by: MARIE,
    emails,
    isInNewsroom: true,
    joinedOn: null,
    name,
    roleIds: [],
  })
}

async function roundOf(personId: string) {
  let rows = await app.database.findMany(activityRounds, { where: { person_id: personId } })
  return rows.toSorted((one, other) => one.begins_on.localeCompare(other.begins_on)).at(-1)
}

async function outcomeOf(personId: string): Promise<string | null | undefined> {
  return (await roundOf(personId))?.outcome
}

async function personRow(id: string) {
  let row = await app.database.find(rosterPeople, id)
  if (row === null) throw new Error('The person is gone.')
  return row
}

/** Answers by the link of the last e-mail to the address. */
async function answer(to: string, wanted: ActivityAnswer, date: string): Promise<void> {
  let html = mail.findLast((message) => message.to === to)!.htmlBody
  let link = [...html.matchAll(/\/l\/([\w-]+)\/activity/g)]
    .map(([, token = '']) => readActivityLink(SECRET, token))
    .find((one) => one?.answer === wanted)
  if (link === null || link === undefined) throw new Error(`The e-mail has no link to ${wanted}.`)
  await rounds.answer(link, morning(date))
}

async function setEmails(personId: string, emails: string[]): Promise<void> {
  await app.database.deleteMany(rosterEmails, { where: { person_id: personId } })
  for (let [index, email] of emails.entries()) {
    await app.database.create(rosterEmails, { email, person_id: personId, position: index + 1 })
  }
}

beforeEach(async () => {
  app = await createTestApp()
  checks = createActivityCheckStore(app.database)
  rounds = createActivityRoundStore(app.database)
  failures = new Map()
  mail = []
})

afterEach(async () => {
  await app.close()
})

describe('a round of the activity question', () => {
  it('asks, reminds twice, warns and drops, each on its day and once', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    assert.deepEqual(await sentOn('2027-08-31'), [])
    let first = await run('2027-09-01')
    assert.deepEqual(first.sent, [`question ${EVA}`])
    assert.equal(first.questions, 1)
    assert.deepEqual(await sentOn('2027-09-01'), [])
    assert.deepEqual(await sentOn('2027-09-28'), [])
    assert.deepEqual(await sentOn('2027-09-29'), [`first-reminder ${EVA}`])
    assert.deepEqual(await sentOn('2027-09-30'), [])
    assert.deepEqual(await sentOn('2027-10-27'), [`second-reminder ${EVA}`])
    assert.deepEqual(await sentOn('2027-11-17'), [`final-warning ${EVA}`])
    assert.deepEqual(await sentOn('2027-11-23'), [])
    assert.equal((await personRow(id)).is_in_newsroom, true)

    let last = await run('2027-11-24')
    assert.deepEqual(last.sent, [`drop ${EVA}`])
    assert.equal(last.drops, 1)
    let person = await personRow(id)
    assert.equal(person.is_in_newsroom, false)
    assert.equal(person.left_on, '2027-11-23')
    assert.equal(person.changed_by_email, null)
    assert.equal(await outcomeOf(id), 'dropped')
    assert.deepEqual(await sentOn('2027-11-25'), [])
    assert.deepEqual(await sentOn('2028-03-01'), [])
  })

  it('leaves out who is active, who has no address and who is outside', async () => {
    let issueId = await seedIssue(app)
    await addPerson('Tereza Vlková', ['tereza.vlkova@external.test'])
    await seedArticle(app, issueId, 'Kam po maturitě', { at: morning('2027-06-01') })
    await addPerson('Adam Nový', ['adam@external.test'], '2026-10-01')
    await addPerson('Bez Adresy', [])
    let left = await addPerson('Jan Dvořák', [JAN])
    await app.database.update(rosterPeople, left, { is_in_newsroom: false })
    await addPerson('Eva Adamová', [EVA])
    assert.deepEqual(await sentOn('2027-09-01'), [`question ${EVA}`])
    assert.equal((await app.database.findMany(activityRounds)).length, 1)
  })

  it('asks somebody accepted in Žádosti once a year has passed', async () => {
    await createRosterRoleStore(app.database).add({ name: 'Autor', webLabel: 'Autoři' })
    let [role] = await app.database.findMany(rosterRoles)
    let applicant = { email: JAN, name: 'Jan Dvořák', requestId: 'request-1' }
    let accepted = await createEnrolmentStore(app.database).accept({
      ...applicant,
      at: morning('2027-02-01'),
      by: MARIE,
      personId: null,
      roleIds: [role!.id],
      seenPersonIds: [],
    })
    assert.equal(accepted.kind, 'accepted')
    assert.deepEqual(await sentOn('2027-09-01'), [])
    assert.deepEqual(await sentOn('2028-03-01'), [`question ${JAN}`])
  })

  it('writes to each of two people who share an address, with a link of their own', async () => {
    await addPerson('Eva Adamová', [EVA])
    await addPerson('Karel Adam', [EVA])
    assert.equal((await run('2027-09-01')).questions, 2)
    assert.equal(new Set(mail.map(({ htmlBody }) => htmlBody)).size, 2)
  })

  it('keeps one first day of contributions for everybody asked in it', async () => {
    await addPerson('Eva Adamová', [EVA])
    let late = await addPerson('Jan Dvořák', [])
    await run('2027-09-01')
    await setEmails(late, [JAN])
    assert.deepEqual(await sentOn('2027-09-20'), [`question ${JAN}`])
    let since = new Set(
      (await app.database.findMany(activityRounds)).map((row) => row.contributions_since),
    )
    assert.deepEqual([...since], ['2026-09-01'])
    assert.equal((await roundOf(late))?.asked_on, '2027-09-20')
  })

  it('asks nobody for the first time once the month is over', async () => {
    let id = await addPerson('Eva Adamová', [])
    await run('2027-09-01')
    await setEmails(id, [EVA])
    assert.deepEqual(await sentOn('2027-10-01'), [])
    assert.deepEqual(await sentOn('2028-03-01'), [`question ${EVA}`])
  })
})

describe('an end of the round before the drop', () => {
  let id: string

  beforeEach(async () => {
    id = await addPerson('Eva Adamová', [EVA])
    await run('2027-09-01')
  })

  it('comes with a contribution, up to the very morning of the drop', async () => {
    for (let date of ['2027-09-29', '2027-10-27', '2027-11-17']) await run(date)
    let issueId = await seedIssue(app)
    await seedArticle(app, issueId, 'Kam po maturitě', {
      at: morning('2027-11-23'),
      authors: [{ email: EVA, name: 'Eva Adamová' }],
    })
    let last = await run('2027-11-24')
    assert.deepEqual([last.sent, last.drops], [[], 0])
    assert.equal(await outcomeOf(id), 'active')
    assert.equal((await personRow(id)).is_in_newsroom, true)
  })

  it('comes with an answer, which spares the next round and not the one after', async () => {
    await answer(EVA, 'stay', '2027-09-10')
    assert.deepEqual(await sentOn('2027-09-29'), [])
    assert.deepEqual(await sentOn('2028-03-01'), [])
    assert.deepEqual(await sentOn('2028-09-01'), [`question ${EVA}`])
  })

  it('comes with an answer that they are leaving, or an editor marking them so', async () => {
    let other = await addPerson('Jan Dvořák', [JAN])
    await run('2027-09-02')
    await answer(EVA, 'leave', '2027-09-10')
    let date = Temporal.PlainDate.from('2027-09-11')
    await changeState(app.database, await personRow(other), {
      at: morning('2027-09-11'),
      by: MARIE,
      isInNewsroom: false,
      today: date,
    })
    assert.deepEqual(await sentOn('2027-09-30'), [])
    assert.deepEqual([await outcomeOf(id), await outcomeOf(other)], ['left', 'left'])
  })

  it('comes with an acceptance in Žádosti', async () => {
    await app.database.update(rosterPeople, id, { came_on: '2027-09-15' })
    assert.deepEqual(await sentOn('2027-09-29'), [])
    assert.equal(await outcomeOf(id), 'active')
  })

  it('comes with the deletion of the person, even while an e-mail is on its way', async () => {
    let mailer = async (message: MailMessage) => {
      await app.database.delete(rosterPeople, id)
      return answerMail(message)
    }
    assert.equal((await run('2027-09-29', { mailer })).error, null)
    assert.deepEqual(await app.database.findMany(activityNotices), [])
    assert.deepEqual(await sentOn('2027-10-27'), [])
  })
})

describe('an e-mail not confirmed', () => {
  it('goes again under its key, and the days count from the confirmed question', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    failures.set(EVA, 'timeout')
    let failed = await run('2027-09-01')
    assert.deepEqual(
      [failed.error, failed.questions, failed.unconfirmed],
      ['1 e-mails were not confirmed', 0, 1],
    )
    assert.equal((await roundOf(id))?.asked_on, null)
    failures.clear()
    assert.deepEqual(await sentOn('2027-09-04'), [`question ${EVA}`])
    assert.equal(new Set(mail.map(({ idempotencyKey }) => idempotencyKey)).size, 1)
    assert.deepEqual(await sentOn('2027-10-01'), [])
    assert.deepEqual(await sentOn('2027-10-02'), [`first-reminder ${EVA}`])
  })

  it('keeps its key when the run died before it was recorded', async () => {
    await addPerson('Eva Adamová', [EVA])
    let dying: ActivityCheckStore = {
      ...checks,
      async record() {
        throw new Error('the process died')
      },
    }
    await assert.rejects(() => run('2027-09-01', { store: dying }))
    assert.deepEqual(await sentOn('2027-09-01'), [`question ${EVA}`])
    assert.equal(mail.length, 2)
    assert.equal(mail[0]?.idempotencyKey, mail[1]?.idempotencyKey)
  })

  it('moves the drop until a warning has been confirmed for a week', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    await run('2027-09-01')
    failures.set(EVA, 'timeout')
    await run('2027-11-17')
    let onDay = await run('2027-11-24')
    assert.deepEqual([onDay.sent, onDay.drops], [[`final-warning ${EVA}`], 0])
    failures.clear()
    assert.deepEqual(await sentOn('2027-11-26'), [`final-warning ${EVA}`])
    assert.equal((await run('2027-12-02')).drops, 0)
    assert.equal((await run('2027-12-03')).drops, 1)
    assert.equal((await personRow(id)).left_on, '2027-12-02')
  })

  it('gives way to the last step missed in an outage', async () => {
    await addPerson('Eva Adamová', [EVA])
    await run('2027-09-01')
    assert.deepEqual(await sentOn('2027-12-15'), [`final-warning ${EVA}`])
    assert.equal((await run('2027-12-21')).drops, 0)
    assert.equal((await run('2027-12-22')).drops, 1)
  })

  it('is not counted as a reminder by the next one', async () => {
    await addPerson('Eva Adamová', [EVA])
    await addPerson('Jan Dvořák', [JAN])
    await run('2027-09-01')
    failures.set(EVA, 'timeout')
    await run('2027-09-29')
    failures.clear()
    await run('2027-10-27')
    let subjectTo = (to: string) => mail.findLast((message) => message.to === to)?.subject
    assert.match(subjectTo(EVA) ?? '', /^Připomínáme se/)
    assert.match(subjectTo(JAN) ?? '', /^Ještě jednou/)
  })

  it('of a drop goes again until the person is back', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    for (let date of ['2027-09-01', '2027-11-17']) await run(date)
    failures.set(EVA, 'timeout')
    assert.equal((await run('2027-11-24')).drops, 1)
    assert.deepEqual(await sentOn('2027-11-25'), [`drop ${EVA}`])
    await changeState(app.database, await personRow(id), {
      at: morning('2027-11-25'),
      by: MARIE,
      isInNewsroom: true,
      today: Temporal.PlainDate.from('2027-11-25'),
    })
    assert.deepEqual(await sentOn('2027-11-26'), [])
  })

  it('does not start the job over within the run', async () => {
    for (let number = 0; number < 20; number += 1) {
      let email = `clovek-${number}@external.test`
      await addPerson(`Člověk ${number}`, [email])
      failures.set(email, 'timeout')
    }
    let failed = await run('2027-09-01')
    assert.deepEqual([failed.sent.length, failed.unconfirmed], [20, 20])
  })
})

describe('a run with more e-mails than it may send', () => {
  it('sends the most urgent first and leaves the rest for the next day', async () => {
    await addPerson('Eva Adamová', [EVA])
    await run('2027-09-01')
    for (let number = 0; number < 205; number += 1) {
      await addPerson(`Člověk ${number}`, [`clovek-${number}@external.test`])
    }
    /* On the 29th the first person's reminder is due beside the questions to all the others. */
    let first = await run('2027-09-29')
    assert.deepEqual([first.sent.length, first.reminders, first.questions], [200, 1, 199])
    let second = await run('2027-09-30')
    assert.deepEqual([second.sent.length, second.questions], [6, 6])
  })
})

describe('an address', () => {
  it('refused by the mail service never leads to a drop, and does not fail the run', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    failures.set(EVA, 'invalid_recipient')
    let refused = await run('2027-09-01')
    assert.deepEqual([refused.error, refused.refused, refused.unconfirmed], [null, 1, 0])
    await run('2027-12-15')
    await run('2027-12-31')
    assert.equal((await personRow(id)).is_in_newsroom, true)
    assert.equal((await roundOf(id))?.asked_on, null)
  })

  it('beside one that works holds nothing back', async () => {
    await addPerson('Eva Adamová', [EVA, JAN])
    failures.set(EVA, 'invalid_recipient')
    let first = await run('2027-09-01')
    assert.deepEqual([first.questions, first.refused], [1, 1])
    for (let date of ['2027-11-17']) await run(date)
    assert.equal((await run('2027-11-24')).drops, 1)
  })

  it('that replaced the one warned has a week of its own', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    for (let date of ['2027-09-01', '2027-11-17']) await run(date)
    await setEmails(id, [JAN])
    let onDay = await run('2027-11-24')
    assert.deepEqual([onDay.sent, onDay.drops], [[`final-warning ${JAN}`], 0])
    assert.deepEqual((await run('2027-12-01')).sent, [`drop ${JAN}`])
  })

  it('given back after another took its place is not dropped before the day named last', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    for (let date of ['2027-09-01', '2027-11-17']) await run(date)
    await setEmails(id, [JAN])
    assert.deepEqual(await sentOn('2027-11-20'), [`final-warning ${JAN}`])
    await setEmails(id, [EVA, JAN])
    assert.equal((await run('2027-11-24')).drops, 0)
    assert.equal((await run('2027-11-27')).drops, 1)
  })

  it('changed or repaired gets no notice of the drop once the 30 days to return are over', async () => {
    let id = await addPerson('Eva Adamová', [EVA, 'eva.jina@external.test'])
    failures.set('eva.jina@external.test', 'timeout')
    for (let date of ['2027-09-01', '2027-11-17', '2027-11-24']) await run(date)
    assert.deepEqual(await sentOn('2027-12-24'), ['drop eva.jina@external.test'])
    failures.clear()
    assert.deepEqual(await sentOn('2027-12-25'), [])
    await setEmails(id, [JAN])
    assert.deepEqual(await sentOn('2028-06-01'), [])
  })

  it('removed altogether leaves the person in the newsroom, asked anew once there is one', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    for (let date of ['2027-09-01', '2027-11-17']) await run(date)
    await setEmails(id, [])
    let onDay = await run('2027-11-24')
    assert.deepEqual([onDay.sent, onDay.drops], [[], 0])
    await setEmails(id, [JAN])
    assert.deepEqual(await sentOn('2028-03-01'), [`question ${JAN}`])
    assert.equal((await roundOf(id))?.begins_on, '2028-03-01')
  })
})

describe('the way back and the years after', () => {
  it('brings a dropped person back by the notice, and asks them no sooner than in a year', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    for (let date of ['2027-09-01', '2027-11-17', '2027-11-24']) await run(date)
    await answer(EVA, 'return', '2027-12-24')
    let person = await personRow(id)
    assert.deepEqual([person.is_in_newsroom, person.came_on], [true, '2027-12-24'])
    assert.deepEqual(await sentOn('2028-03-01'), [])
    assert.deepEqual(await sentOn('2028-09-01'), [])
    assert.deepEqual(await sentOn('2029-03-01'), [`question ${EVA}`])
  })

  it('carries a question that never left over to the next round', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    failures.set(EVA, 'timeout')
    await run('2027-09-01')
    failures.clear()
    assert.deepEqual(await sentOn('2028-03-01'), [`question ${EVA}`])
    let round = await roundOf(id)
    assert.deepEqual([round?.begins_on, round?.asked_on], ['2028-03-01', '2028-03-01'])
    assert.equal((await app.database.findMany(activityRounds)).length, 1)
  })

  it('keeps the key of a question that may have left on the eve of the next round', async () => {
    await addPerson('Eva Adamová', [EVA])
    failures.set(EVA, 'timeout')
    for (let date of ['2027-09-01', '2028-02-29', '2028-03-01']) await run(date)
    assert.equal(mail.length, 3)
    assert.equal(new Set(mail.map(({ idempotencyKey }) => idempotencyKey)).size, 1)
  })

  it('deletes a round once a round begins a year after it ended', async () => {
    let id = await addPerson('Eva Adamová', [EVA])
    await run('2027-09-01')
    await answer(EVA, 'stay', '2027-09-10')
    let kept = async () =>
      (await app.database.findMany(activityRounds, { where: { person_id: id } })).map(
        ({ begins_on }) => begins_on,
      )
    await run('2028-09-01')
    assert.deepEqual(await kept(), ['2027-09-01', '2028-09-01'])
    await answer(EVA, 'stay', '2028-09-10')
    await run('2029-03-01')
    assert.deepEqual(await kept(), ['2028-09-01'])
    assert.equal((await app.database.findMany(activityNotices)).length, 1)
  })
})

describe('something sent on the day of the drop', () => {
  it('proposes the return', async () => {
    /* A roster without roles proposes nobody. */
    await createRosterRoleStore(app.database).add({ name: 'Autor', webLabel: 'Autoři' })
    await addPerson('Eva Adamová', [EVA])
    for (let date of ['2027-09-01', '2027-11-17', '2027-11-24']) await run(date)
    let issueId = await seedIssue(app)
    let at = morning('2027-11-24').add({ hours: 5 })
    await seedArticle(app, issueId, 'Kam po maturitě', {
      at,
      authors: [{ email: EVA, name: 'Eva Adamová' }],
    })
    let { waiting } = await createSuggestionStore(app.database).list(at)
    assert.deepEqual(
      waiting.map(({ email }) => email),
      [EVA],
    )
  })
})
