import type { Database } from 'remix/data-table'
import { inList, isNull } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { droppedOn, isLastChange, RETURN_FOR } from '../domain/activity-answer.ts'
import type { ActivityEmail } from '../domain/activity-email-text.ts'
import {
  type ActivityNotice,
  type ActivityStep,
  addressesToMail,
  dropsFrom,
  startsAgain,
  stepInForce,
} from '../domain/activity-ladder.ts'
import { roundBegunBy, roundToAskIn, yearBefore } from '../domain/activity-round.ts'
import type { RosterPerson } from '../domain/roster.ts'
import { day } from '../domain/suggestion-rule.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { readActivePeople, readContributionsSince } from './active-people.server.ts'
import { changeState, optionalDay, readPeople } from './roster-people.server.ts'
import {
  activityNotices,
  type ActivityNoticesRow,
  activityRounds,
  type ActivityRoundsRow,
  rosterPeople,
} from './schema.generated.ts'

export type ActivityBatch = {
  /** How many people the batch marked as outside the newsroom. */
  dropped: number
  /** Empty once nothing is left to send. */
  emails: readonly ActivityEmail[]
}

/**
 * What the job of the activity question reads and writes. `at` is the moment of the run, by which
 * everything is counted and dated, however long the run takes.
 */
export type ActivityCheckStore = {
  /** Deletes the rounds a year old, and opens those of the round that begins now. */
  begin(at: Temporal.Instant): Promise<void>
  /**
   * Ends the rounds of whoever left or is active, drops whoever is due, and writes down up to `size`
   * e-mails that are due, without those in `tried`. All of it from how things stand at the call.
   */
  nextBatch(
    at: Temporal.Instant,
    options: { size: number; tried: ReadonlySet<string> },
  ): Promise<ActivityBatch>
  /** Records the e-mails the mail service confirmed. */
  record(noticeIds: readonly string[], at: Temporal.Instant): Promise<void>
}

type ReadRound = {
  askedOn: Temporal.PlainDate | null
  notices: readonly ActivityNoticesRow[]
  person: RosterPerson
  row: ActivityRoundsRow
}

type DistributiveOmit<Type, Key extends PropertyKey> = Type extends unknown
  ? Omit<Type, Key>
  : never

type Due = { email: ActivityEmail; isWritten: boolean }

/* Whoever is nearest to the end goes first when the run cannot send everything. */
const MOST_URGENT_FIRST: readonly ActivityStep[] = [
  'drop',
  'final-warning',
  'second-reminder',
  'first-reminder',
  'question',
]

function toNotice({ email, sent_at, step }: ActivityNoticesRow): ActivityNotice {
  let sentAt = optionalInstant(sent_at)
  return { email, sentOn: sentAt === null ? null : day(sentAt), step }
}

async function writeNotice(
  transaction: Database,
  {
    at,
    email,
    id,
    roundId,
    step,
  }: {
    at: Temporal.Instant
    email: string
    id: string
    roundId: string
    step: ActivityStep
  },
): Promise<void> {
  await transaction.create(activityNotices, {
    email,
    id,
    round_id: roundId,
    sent_at: null,
    step,
    written_at: stamp(at),
  })
}

async function deleteOldRounds(transaction: Database, today: Temporal.PlainDate): Promise<void> {
  let keptSince = yearBefore(roundBegunBy(today))
  let old = (await transaction.findMany(activityRounds)).filter((row) => {
    let endedAt = optionalInstant(row.ended_at)
    return endedAt !== null && Temporal.PlainDate.compare(day(endedAt), keptSince) < 0
  })
  if (old.length === 0) return
  await transaction.deleteMany(activityRounds, {
    where: inList(
      activityRounds.id,
      old.map(({ id }) => id),
    ),
  })
}

/** Opens the rounds of everybody to ask, all with the same first day of contributions. */
async function openRounds(transaction: Database, beginsOn: Temporal.PlainDate): Promise<void> {
  let term = {
    begins_on: beginsOn.toString(),
    contributions_since: (await readContributionsSince(transaction, beginsOn)).toString(),
  }
  let open = await transaction.findMany(activityRounds, { where: isNull(activityRounds.ended_at) })
  for (let { asked_on, begins_on, id } of open) {
    if (begins_on === term.begins_on || !startsAgain(optionalDay(asked_on), beginsOn)) continue
    /* A question not confirmed keeps its row and so its key: it may have arrived all the same. */
    if (asked_on !== null)
      await transaction.deleteMany(activityNotices, { where: { round_id: id } })
    await transaction.update(activityRounds, id, { ...term, asked_on: null })
  }

  let inRound = await transaction.findMany(activityRounds, {
    where: { begins_on: term.begins_on },
  })
  let notToAsk = new Set([
    ...[...open, ...inRound].map(({ person_id }) => person_id),
    ...(await readActivePeople(transaction, beginsOn)).keys(),
  ])
  for (let { emails, id, isInNewsroom } of await readPeople(transaction)) {
    if (!isInNewsroom || emails.length === 0 || notToAsk.has(id)) continue
    await transaction.create(activityRounds, {
      ...term,
      asked_on: null,
      ended_at: null,
      id: newRowId(),
      outcome: null,
      person_id: id,
    })
  }
}

/** Ends the round of whoever left the newsroom or showed another sign of activity in it. */
async function endSettledRounds(transaction: Database, at: Temporal.Instant): Promise<void> {
  let open = await transaction.findMany(activityRounds, { where: isNull(activityRounds.ended_at) })
  let members = new Set(
    (await readPeople(transaction)).filter((one) => one.isInNewsroom).map(({ id }) => id),
  )
  for (let [beginsOn, rows] of Map.groupBy(open, ({ begins_on }) => begins_on)) {
    let active = await readActivePeople(transaction, Temporal.PlainDate.from(beginsOn))
    for (let { id, person_id } of rows) {
      let isMember = members.has(person_id)
      if (isMember && !active.has(person_id)) continue
      await transaction.update(activityRounds, id, {
        ended_at: stamp(at),
        outcome: isMember ? 'active' : 'left',
      })
    }
  }
}

async function readRounds(transaction: Database): Promise<ReadRound[]> {
  let people = new Map((await readPeople(transaction)).map((person) => [person.id, person]))
  let notices = Map.groupBy(await transaction.findMany(activityNotices), ({ round_id }) => round_id)
  return (await transaction.findMany(activityRounds)).map((row) => ({
    askedOn: optionalDay(row.asked_on),
    notices: notices.get(row.id) ?? [],
    /* A round is deleted with its person. */
    person: people.get(row.person_id)!,
    row,
  }))
}

function stepOf({ askedOn, notices, person }: ReadRound, today: Temporal.PlainDate): ActivityStep {
  return stepInForce({ askedOn, emails: person.emails, notices: notices.map(toNotice) }, today)
}

/**
 * Drops everybody whose ladder came to its end, with the notice of it written at once, so one the
 * process did not live to send goes from the next run.
 */
async function dropDue(transaction: Database, at: Temporal.Instant): Promise<number> {
  let due = (await readRounds(transaction)).filter(
    (round) => round.row.ended_at === null && stepOf(round, day(at)) === 'drop',
  )
  for (let { person, row } of due) {
    let personRow = await transaction.find(rosterPeople, person.id)
    if (personRow === null) continue
    await changeState(transaction, personRow, {
      at,
      by: null,
      isInNewsroom: false,
      today: droppedOn(at),
    })
    await transaction.update(activityRounds, row.id, { ended_at: stamp(at), outcome: 'dropped' })
    for (let email of person.emails) {
      await writeNotice(transaction, { at, email, id: newRowId(), roundId: row.id, step: 'drop' })
    }
  }
  return due.length
}

/**
 * Whether the person was told of the drop and the days to come back by its link are over. A notice
 * sent then, to an address changed or repaired since, would open the way back again.
 */
function isReturnOver(notices: readonly ActivityNoticesRow[], today: Temporal.PlainDate): boolean {
  return notices.map(toNotice).some(({ sentOn, step }) => {
    if (step !== 'drop' || sentOn === null) return false
    return Temporal.PlainDate.compare(sentOn.add(RETURN_FOR), today) < 0
  })
}

/**
 * What the round's e-mail of the step in force says; `null` for a round with none. A drop has its
 * notice while it is the person's last change: whoever has come back since has no use for it.
 */
function letterOf(
  round: ReadRound,
  today: Temporal.PlainDate,
): DistributiveOmit<ActivityEmail, 'noticeId' | 'to'> | null {
  let { askedOn, notices, person, row } = round
  let common = {
    hasRoles: person.roles.length > 0,
    roundId: row.id,
  }
  let endedAt = optionalInstant(row.ended_at)
  if (endedAt !== null) {
    let isDropLast =
      row.outcome === 'dropped' && !person.isInNewsroom && isLastChange(endedAt, person.leftOn)
    if (!isDropLast || isReturnOver(notices, today)) return null
    return {
      ...common,
      outsideSince: day(endedAt),
      returnsUntil: today.add(RETURN_FOR),
      step: 'drop',
    }
  }
  let step = stepOf(round, today)
  if (askedOn === null || step === 'question') return { ...common, step: 'question' }
  if (step !== 'final-warning' && step !== 'drop') {
    let isReminded = notices.some((one) => one.step === 'first-reminder' && one.sent_at !== null)
    return { ...common, askedOn, isFirst: step === 'first-reminder' || !isReminded, step }
  }
  let ladder = { askedOn, emails: person.emails, notices: notices.map(toNotice) }
  return { ...common, askedOn, dropsFrom: dropsFrom(ladder, today), step: 'final-warning' }
}

/** The rounds' e-mails still to send today, the most urgent first. */
function dueEmails(rounds: readonly ReadRound[], today: Temporal.PlainDate): Due[] {
  let due = rounds.flatMap((round): Due[] => {
    let letter = letterOf(round, today)
    if (letter === null) return []
    let { notices, person } = round
    let addresses = addressesToMail(letter.step, {
      emails: person.emails,
      notices: notices.map(toNotice),
    })
    return addresses.map((to) => {
      let written = notices.find(({ email, step }) => email === to && step === letter.step)
      return {
        email: { ...letter, noticeId: written?.id ?? newRowId(), to },
        isWritten: written !== undefined,
      }
    })
  })
  return due.toSorted(
    (one, other) =>
      MOST_URGENT_FIRST.indexOf(one.email.step) - MOST_URGENT_FIRST.indexOf(other.email.step),
  )
}

/** The rounds of the activity question (#1591) as its daily job moves them on. */
export function createActivityCheckStore(database: Database): ActivityCheckStore {
  function write<T>(run: (transaction: Database) => Promise<T>): Promise<T> {
    return oneAtATime(database, () => database.transaction(run))
  }

  return {
    begin(at) {
      return write(async (transaction) => {
        let today = day(at)
        await deleteOldRounds(transaction, today)
        let beginsOn = roundToAskIn(today)
        if (beginsOn !== null) await openRounds(transaction, beginsOn)
      })
    },

    nextBatch(at, { size, tried }) {
      return write(async (transaction) => {
        await endSettledRounds(transaction, at)
        let dropped = await dropDue(transaction, at)
        let batch = dueEmails(await readRounds(transaction), day(at))
          .filter(({ email }) => !tried.has(email.noticeId))
          .slice(0, size)
        for (let { email, isWritten } of batch) {
          if (isWritten) continue
          let { noticeId, roundId, step, to } = email
          await writeNotice(transaction, { at, email: to, id: noticeId, roundId, step })
        }
        return { dropped, emails: batch.map(({ email }) => email) }
      })
    },

    record(noticeIds, at) {
      return write(async (transaction) => {
        for (let id of noticeIds) {
          /* Gone with its person, whom an administrator deleted while the e-mail was on its way. */
          let notice = await transaction.find(activityNotices, id)
          if (notice === null) continue
          await transaction.update(activityNotices, id, { sent_at: stamp(at) })
          let round = await transaction.find(activityRounds, notice.round_id)
          if (notice.step !== 'question' || round?.asked_on !== null) continue
          await transaction.update(activityRounds, round.id, { asked_on: day(at).toString() })
        }
      })
    },
  }
}
