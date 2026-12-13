import type { Availability, Period } from '../calendar/free-busy.server.ts'
import type { Meeting, MeetingInvitee, VoteValue } from '../data/meetings.server.ts'
import { pragueInstant } from './time.ts'

/**
 * What stands in for a vote until it is sent: what the calendar of a member on the domain says of
 * each date (`product.md` § Votes and what stands in for one). It is never a vote, so nothing here
 * is counted, and it is not stored.
 */

/** What each invitee's calendar says of each date: by the invitee's id, then by the date's. */
export type Estimates = ReadonlyMap<number, ReadonlyMap<number, Availability>>

export const ESTIMATE_LABELS: Readonly<Record<Availability, string>> = {
  busy: 'obsazeno',
  free: 'volno',
  unknown: 'nevíme',
}

/** A calendar that says something; about the rest the vote form stays silent. */
export type KnownAvailability = Exclude<Availability, 'unknown'>

type MeetingDates = Pick<Meeting, 'durationMinutes' | 'slots' | 'state'>

/**
 * The dates an estimate may stand at: those ahead, while the meeting votes or waits for its date.
 * A begun date can no longer be picked, and a meeting in any later state is decided.
 */
export function estimatedSlots(meeting: MeetingDates, at: Temporal.Instant): Meeting['slots'] {
  if (meeting.state !== 'voting' && meeting.state !== 'pick') return []
  return meeting.slots.filter(
    (slot) => Temporal.Instant.compare(pragueInstant(slot.startsAt), at) > 0,
  )
}

/** The time a date takes, from its start on the Prague wall clock. */
export function slotPeriod(startsAt: Temporal.PlainDateTime, durationMinutes: number): Period {
  return {
    end: pragueInstant(startsAt.add({ minutes: durationMinutes })),
    start: pragueInstant(startsAt),
  }
}

/** Whose calendar stands in for their vote: a member on the domain who has sent none. */
export function isEstimated(invitee: Pick<MeetingInvitee, 'kind' | 'votedAt'>): boolean {
  return invitee.kind === 'domain' && invitee.votedAt === null
}

/**
 * What stands at one date in place of the invitee's vote; `null` for _bez hlasu_. A guest without a vote
 * is `unknown`, since the app never reads their calendar. Somebody who has voted gets none, not
 * even at a date added since: the estimate ends with their vote.
 *
 * @param estimates - `null` for a viewer who may not see any, for whom a guest has none either.
 * @param slots - What `estimatedSlots` gives.
 */
export function estimateAt(
  estimates: Estimates | null,
  invitee: Pick<MeetingInvitee, 'id' | 'votedAt'>,
  slotId: number,
  slots: ReadonlySet<number>,
): Availability | null {
  if (estimates === null || invitee.votedAt !== null || !slots.has(slotId)) return null
  return estimates.get(invitee.id)?.get(slotId) ?? 'unknown'
}

/** What the voter's own calendar says, beside a date's time in the vote form (`13a`). */
export const OWN_CALENDAR_LABELS: Readonly<Record<KnownAvailability, string>> = {
  busy: 'v kalendáři obsazeno',
  free: 'v kalendáři volno',
}

/** The choice _Vyplnit podle kalendáře_ makes at a date. */
export const CHOICE_BY_CALENDAR: Readonly<Record<KnownAvailability, VoteValue>> = {
  busy: 'no',
  free: 'yes',
}
