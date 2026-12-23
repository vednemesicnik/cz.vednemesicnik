/**
 * The rounds in which the newsroom is asked who is still in it (#1591): two a year, each known by the
 * day it begins on in Prague.
 */

import type { Issue } from './issue.ts'
import { day } from './suggestion-rule.ts'

const ROUNDS_BEGIN = [
  { day: 1, month: 3 },
  { day: 1, month: 9 },
]

/** The first round the app asks in; the one before it was the sheet's. */
export const FIRST_ROUND = Temporal.PlainDate.from('2027-09-01')

/** The first day of the round that `today` falls into. */
export function roundBegunBy(today: Temporal.PlainDate): Temporal.PlainDate {
  return [today.year - 1, today.year]
    .flatMap((year) => ROUNDS_BEGIN.map((begin) => Temporal.PlainDate.from({ ...begin, year })))
    .filter((begin) => Temporal.PlainDate.compare(begin, today) <= 0)
    .at(-1)!
}

/**
 * The first day of the round that people may be added to on `today`: only in the month the round
 * begins in, `null` in the others. The question to somebody added goes until it is confirmed, in a
 * later month too.
 */
export function roundToAskIn(today: Temporal.PlainDate): Temporal.PlainDate | null {
  let beginsOn = roundBegunBy(today)
  if (Temporal.PlainDate.compare(beginsOn, FIRST_ROUND) < 0) return null
  return beginsOn.toPlainYearMonth().equals(today.toPlainYearMonth()) ? beginsOn : null
}

/** The first day of the next round the app asks in after the one that begins on `beginsOn`. */
export function roundAfter(beginsOn: Temporal.PlainDate): Temporal.PlainDate {
  let next = beginAfter(beginsOn)
  return Temporal.PlainDate.compare(next, FIRST_ROUND) < 0 ? FIRST_ROUND : next
}

/**
 * The first day of the round that may ask again whoever answered in the one that begins on
 * `beginsOn` that they go on, since the answer spares them the next one.
 */
export function roundAfterAnswer(beginsOn: Temporal.PlainDate): Temporal.PlainDate {
  return roundAfter(beginAfter(beginsOn))
}

function beginAfter(beginsOn: Temporal.PlainDate): Temporal.PlainDate {
  return roundBegunBy(beginsOn.add({ months: 6 }))
}

/** The first day of the round before the one that begins on `beginsOn`. */
export function roundBefore(beginsOn: Temporal.PlainDate): Temporal.PlainDate {
  return roundBegunBy(beginsOn.subtract({ days: 1 }))
}

/** The first of the days that are within a year before the round. */
export function yearBefore(beginsOn: Temporal.PlainDate): Temporal.PlainDate {
  return beginsOn.subtract({ years: 1 })
}

/**
 * The first day whose contribution counts in the round: the day the preparation of the issue closed
 * last before it began, so whoever contributed to that issue or later is not asked. An issue closed
 * more than a year before says nothing of the present, and the year itself counts instead.
 */
export function contributionsSince(
  beginsOn: Temporal.PlainDate,
  issues: readonly Pick<Issue, 'closedAt' | 'startedAt'>[],
): Temporal.PlainDate {
  let earliest = yearBefore(beginsOn)
  let lastClosed = issues
    .flatMap(({ closedAt, startedAt }) => (closedAt === null ? [] : [{ closedAt, startedAt }]))
    .filter(({ closedAt }) => Temporal.PlainDate.compare(day(closedAt), beginsOn) < 0)
    .toSorted((one, other) => Temporal.Instant.compare(one.closedAt, other.closedAt))
    .at(-1)
  if (lastClosed === undefined) return earliest
  return Temporal.PlainDate.compare(day(lastClosed.closedAt), earliest) < 0
    ? earliest
    : day(lastClosed.startedAt)
}
