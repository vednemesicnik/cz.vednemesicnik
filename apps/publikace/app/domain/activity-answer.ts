/**
 * The answers to the activity question whether somebody is still in the newsroom (#1591), and until
 * when a link may give each of them.
 */

import type { RosterPerson } from './roster.ts'
import { day } from './suggestion-rule.ts'

/** `stay` and `leave` answer the question and its reminders, `return` the notice of the drop. */
export const ACTIVITY_ANSWERS = ['leave', 'return', 'stay'] as const
export type ActivityAnswer = (typeof ACTIVITY_ANSWERS)[number]

/**
 * How a round ended: `confirmed` by an answer that the person is still in the newsroom, theirs or an
 * editor's for them, `active` by another sign of it, `left` by an answer or an editor, `dropped`
 * without an answer, `returned` by the link in the notice of the drop.
 */
export type ActivityOutcome = 'active' | 'confirmed' | 'dropped' | 'left' | 'returned'

/** One person's question of one round. */
export type ActivityRound = {
  /** The day the question left; `null` while the mail service has not confirmed it. */
  askedOn: Temporal.PlainDate | null
  /** The day the notice of the drop left; `null` while the mail service has not confirmed it. */
  dropNoticeOn: Temporal.PlainDate | null
  /** A return keeps the end of the drop. */
  endedAt: Temporal.Instant | null
  /** `null` while the round runs. */
  outcome: ActivityOutcome | null
}

/**
 * What a link can still do: `waiting` for its button, `done` where what it asks for holds already,
 * `expired`, or `closed` where something that came after it stands in its way.
 */
export type AnswerStanding = 'closed' | 'done' | 'expired' | 'waiting'

/** How long after the question its answers hold once the round ended without a drop. */
const ANSWERED_FOR = Temporal.Duration.from({ days: 84 })

/** How long after the notice of the drop the person can come back by its link. */
export const RETURN_FOR = Temporal.Duration.from({ days: 30 })

/** The day a drop leaves the person on: the last whole one they were in the newsroom. */
export function droppedOn(at: Temporal.Instant): Temporal.PlainDate {
  return day(at).subtract({ days: 1 })
}

/** Whether a drop is the last change of the person's state: a later leaving has a later day. */
export function isLastChange(
  droppedAt: Temporal.Instant,
  leftOn: Temporal.PlainDate | null,
): boolean {
  return leftOn !== null && leftOn.equals(droppedOn(droppedAt))
}

/**
 * Since when the person is outside the newsroom, `null` when nobody knows. A drop, in whichever of
 * their rounds, writes the day before it, so its own day is the first one outside; whoever leaves is
 * outside from that very day.
 */
export function outsideSince(
  leftOn: Temporal.PlainDate | null,
  drops: readonly Temporal.Instant[],
): Temporal.PlainDate | null {
  let drop = drops.find((droppedAt) => isLastChange(droppedAt, leftOn))
  return drop === undefined ? leftOn : day(drop)
}

/**
 * The last day the link holds; `null` while the round runs, since then it holds until the end. An
 * answer given late in a round whose drop was delayed holds that day too, so whoever gave it is not
 * told that their link expired.
 */
export function lastDayOf(
  answer: ActivityAnswer,
  { askedOn, dropNoticeOn, endedAt }: ActivityRound,
): Temporal.PlainDate | null {
  if (endedAt === null) return null
  let endedOn = day(endedAt)
  if (answer === 'return') return (dropNoticeOn ?? endedOn).add(RETURN_FOR)
  let lastDay = (askedOn ?? endedOn).add(ANSWERED_FOR)
  return Temporal.PlainDate.compare(endedOn, lastDay) > 0 ? endedOn : lastDay
}

export function standingOf(
  answer: ActivityAnswer,
  {
    person,
    round,
    today,
  }: {
    person: Pick<RosterPerson, 'isInNewsroom' | 'leftOn'>
    round: ActivityRound
    today: Temporal.PlainDate
  },
): AnswerStanding {
  let { outcome } = round
  let isAfterDrop = outcome === 'dropped' || outcome === 'returned'
  if (answer === 'return' && !isAfterDrop) return 'closed'
  /* What a link asks for and already holds is done however late the link is opened: the page of an
     expired one would ask whoever has answered to write to the newsroom. */
  if (answer === 'leave' && !person.isInNewsroom) return 'done'
  if (answer === 'return' && person.isInNewsroom) return 'done'
  /* A drop comes as the question's links expire. Whoever it left outside has the way back in the
     newer e-mail, which the page of a closed link leads to and that of an expired one does not. */
  if (answer === 'stay' && outcome === 'dropped' && !person.isInNewsroom) return 'closed'

  let lastDay = lastDayOf(answer, round)
  if (lastDay !== null && Temporal.PlainDate.compare(today, lastDay) > 0) return 'expired'

  switch (answer) {
    case 'leave':
      return outcome === 'left' || isAfterDrop ? 'closed' : 'waiting'
    case 'stay':
      if (!person.isInNewsroom) return 'closed'
      return outcome === null || outcome === 'active' ? 'waiting' : 'done'
    case 'return':
      return round.endedAt !== null && isLastChange(round.endedAt, person.leftOn)
        ? 'waiting'
        : 'closed'
  }
}
