import type { Meeting } from '../data/meetings.server.ts'

/**
 * When a meeting nobody confirmed is given up (`product.md` § Meeting states): 14 days after its
 * last proposed date the organiser is warned, and the night after that the app cancels it. The
 * warning, the cancellation and the guests' links all count from here.
 */

/** Days an unconfirmed meeting outlives its last proposed date. */
export const ABANDONED_AFTER_DAYS = 14

type ProposedDates = Pick<Meeting, 'deadline' | 'durationMinutes' | 'slots'>

/** The wall-clock end of the meeting's latest proposed date; the deadline's end without one. */
export function lastProposedEnd(meeting: ProposedDates): Temporal.PlainDateTime {
  let latest = meeting.slots.reduce<Temporal.PlainDateTime | null>(
    (found, slot) =>
      found === null || Temporal.PlainDateTime.compare(slot.startsAt, found) > 0
        ? slot.startsAt
        : found,
    null,
  )
  if (latest === null) return meeting.deadline.add({ days: 1 }).toPlainDateTime()
  return latest.add({ minutes: meeting.durationMinutes })
}

/**
 * The Prague day in whose night the app cancels the meeting while no date is confirmed: the first
 * one that begins with the 14 days over.
 */
export function cancelsOn(meeting: ProposedDates): Temporal.PlainDate {
  return lastProposedEnd(meeting)
    .toPlainDate()
    .add({ days: ABANDONED_AFTER_DAYS + 1 })
}

/** The day the organiser is warned of it, in the morning. */
export function warnsOn(meeting: ProposedDates): Temporal.PlainDate {
  return cancelsOn(meeting).subtract({ days: 1 })
}
