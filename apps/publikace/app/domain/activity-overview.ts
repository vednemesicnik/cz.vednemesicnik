/**
 * What the editors-in-chief see of the activity question (#1734): how everybody in the newsroom
 * stands in the round that runs, worked out from the roster as it is now. So whoever has left,
 * returned or sent something since looks so at once, though the job writes it down only the next
 * morning.
 */

import type { ActivityReason } from './activity.ts'
import { type ActivityRound, isLastChange, lastDayOf } from './activity-answer.ts'
import {
  type ActivityNotice,
  type ActivityStep,
  confirmedOn,
  dropsFrom,
  lastConfirmed,
  stepInForce,
} from './activity-ladder.ts'
import { roundToAskIn } from './activity-round.ts'
import type { RosterPerson } from './roster.ts'
import { day } from './suggestion-rule.ts'

type SentStep = Exclude<ActivityStep, 'drop'>

export type ActivityState =
  /** Nobody asks them, or no longer; `null` where the reason has gone since. */
  | { kind: 'active'; reason: ActivityReason | null }
  /** Outside the newsroom without an answer. */
  | {
      kind: 'dropped'
      /** Whether the notice of it left. */
      isTold: boolean
      outsideSince: Temporal.PlainDate
      /** The last day the link in the notice takes them back. */
      returnsUntil: Temporal.PlainDate
    }
  /** Outside the newsroom by an answer or an editor; `null` when nobody knows since when. */
  | { kind: 'left'; since: Temporal.PlainDate | null }
  /** The next round asks them: they got an address only after this one had asked. */
  | { kind: 'next-round' }
  | { kind: 'no-address' }
  /** Back in the newsroom after this round had them outside it. */
  | { kind: 'returned' }
  /** They go on, by an answer of theirs or an editor's for them. */
  | { kind: 'staying'; since: Temporal.PlainDate }
  /** The question has not been tried yet. */
  | { kind: 'to-ask' }
  /** The e-mail in force was written and the mail service confirmed it to no address. */
  | { kind: 'unconfirmed'; step: SentStep; triedSince: Temporal.PlainDate }
  | {
      kind: 'waiting'
      /** The first day outside the newsroom unless they answer. */
      dropsFrom: Temporal.PlainDate
      /** The last e-mail confirmed. */
      last: { on: Temporal.PlainDate; step: SentStep }
    }

/** An e-mail of a round, with the day it was first written. */
export type OverviewNotice = ActivityNotice & { writtenOn: Temporal.PlainDate }

export type OverviewRound = Omit<ActivityRound, 'dropNoticeOn'> & {
  beginsOn: Temporal.PlainDate
  id: string
  notices: readonly OverviewNotice[]
  personId: string
}

export type OverviewEntry = {
  /** The first day of the round that waits for them; `null` where none does. */
  begunOn: Temporal.PlainDate | null
  person: RosterPerson
  /** The round an editor may end for them; `null` where none waits for an answer. */
  roundId: string | null
  state: ActivityState
}

function openState(
  { askedOn, notices }: OverviewRound,
  { emails }: RosterPerson,
  today: Temporal.PlainDate,
): ActivityState {
  if (emails.length === 0) return { kind: 'no-address' }
  let round = { askedOn, emails, notices }
  let step = stepInForce(round, today)
  if (step !== 'drop' && confirmedOn(step, round) === null) {
    let tried = notices
      .filter((notice) => notice.step === step && emails.includes(notice.email))
      .map(({ writtenOn }) => writtenOn)
      .toSorted(Temporal.PlainDate.compare)
    let triedSince = tried.at(0)
    if (triedSince !== undefined) return { kind: 'unconfirmed', step, triedSince }
  }
  let last = lastConfirmed(round)
  if (askedOn === null || last === null) return { kind: 'to-ask' }
  return { dropsFrom: dropsFrom({ ...round, askedOn }, today), kind: 'waiting', last }
}

function droppedState(round: OverviewRound, endedAt: Temporal.Instant): ActivityState {
  let dropNoticeOn = confirmedDropOn(round.notices)
  return {
    isTold: dropNoticeOn !== null,
    kind: 'dropped',
    outsideSince: day(endedAt),
    returnsUntil: lastDayOf('return', { ...round, dropNoticeOn })!,
  }
}

/** The last day the notice of the drop left, to whichever address. */
function confirmedDropOn(notices: readonly OverviewNotice[]): Temporal.PlainDate | null {
  let days = notices
    .flatMap(({ sentOn, step }) => (step === 'drop' && sentOn !== null ? [sentOn] : []))
    .toSorted(Temporal.PlainDate.compare)
  return days.at(-1) ?? null
}

function roundState(
  round: OverviewRound,
  person: RosterPerson,
  { reason, today }: { reason: ActivityReason | null; today: Temporal.PlainDate },
): ActivityState {
  let { endedAt, outcome } = round
  if (!person.isInNewsroom) {
    if (outcome === 'dropped' && endedAt !== null && isLastChange(endedAt, person.leftOn)) {
      return droppedState(round, endedAt)
    }
    return { kind: 'left', since: person.leftOn }
  }
  if (endedAt === null) {
    return reason === null ? openState(round, person, today) : { kind: 'active', reason }
  }
  switch (outcome) {
    case 'confirmed':
      return { kind: 'staying', since: day(endedAt) }
    case 'dropped':
    case 'left':
    case 'returned':
      return { kind: 'returned' }
    default:
      return { kind: 'active', reason }
  }
}

function stateWithoutRound(
  { emails }: RosterPerson,
  { isAsking, reason }: { isAsking: boolean; reason: ActivityReason | null },
): ActivityState {
  if (reason !== null) return { kind: 'active', reason }
  if (emails.length === 0) return { kind: 'no-address' }
  return { kind: isAsking ? 'to-ask' : 'next-round' }
}

/** Whether the drop is what the person is outside the newsroom by and its link still takes them back. */
function canReturn(round: OverviewRound, person: RosterPerson, today: Temporal.PlainDate): boolean {
  let { endedAt, outcome } = round
  if (outcome !== 'dropped' || endedAt === null || person.isInNewsroom) return false
  if (!isLastChange(endedAt, person.leftOn)) return false
  let dropNoticeOn = confirmedDropOn(round.notices)
  /* A notice that has not left is tried every day, and its days are counted from when it does. */
  if (dropNoticeOn === null) return true
  let lastDay = lastDayOf('return', { ...round, dropNoticeOn })!
  return Temporal.PlainDate.compare(today, lastDay) <= 0
}

/**
 * Everybody the round that begins on `beginsOn` has anything to say of: those in the newsroom, and
 * those outside it whose round this is. A round begun earlier stands in for it while it runs, and
 * after a drop for as long as the link in the notice takes the person back.
 */
export function activityOverview({
  activeIn,
  beginsOn,
  people,
  rounds,
  today,
}: {
  /** Who is active in the round that begins on the day, for each round `rounds` holds and this one. */
  activeIn: (beginsOn: Temporal.PlainDate) => ReadonlyMap<string, ActivityReason>
  beginsOn: Temporal.PlainDate
  people: readonly RosterPerson[]
  rounds: readonly OverviewRound[]
  today: Temporal.PlainDate
}): OverviewEntry[] {
  let ofPerson = Map.groupBy(rounds, ({ personId }) => personId)
  let isAsking = roundToAskIn(today)?.equals(beginsOn) ?? false
  return people.flatMap((person): OverviewEntry[] => {
    let ownRounds = ofPerson.get(person.id) ?? []
    let round =
      ownRounds.find((one) => one.endedAt === null || one.beginsOn.equals(beginsOn)) ??
      ownRounds.find((one) => canReturn(one, person, today))
    let reason = activeIn(round?.beginsOn ?? beginsOn).get(person.id) ?? null
    if (round === undefined) {
      if (!person.isInNewsroom) return []
      let state = stateWithoutRound(person, { isAsking, reason })
      return [{ begunOn: null, person, roundId: null, state }]
    }
    let canConfirm = round.endedAt === null && person.isInNewsroom && reason === null
    return [
      {
        begunOn: canConfirm ? round.beginsOn : null,
        person,
        roundId: canConfirm ? round.id : null,
        state: roundState(round, person, { reason, today }),
      },
    ]
  })
}

/** Whether the final warning reached the person, so that only an answer keeps them from the drop. */
export function isWarned(state: ActivityState): boolean {
  return state.kind === 'waiting' && state.last.step === 'final-warning'
}
