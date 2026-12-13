import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Availability, Period } from '../calendar/free-busy.server.ts'
import type { Meeting, MeetingInvitee, VoteValue } from '../data/meetings.server.ts'
import { pragueInstant } from './time.ts'

/**
 * What stands in for a vote until it is sent: what the calendar of a member on the domain says of
 * each date (`product.md` § Votes and what stands in for one). It is never a vote, so nothing here
 * is counted, and it is not stored.
 */

export type Estimates = {
  /** What each invitee's calendar says of each date: by the invitee's id, then by the date's. */
  said: ReadonlyMap<number, ReadonlyMap<number, Availability>>
  /** The ids of the invitees whose calendar did not answer for some date. */
  silent: ReadonlySet<number>
}

export const ESTIMATE_LABELS: Readonly<Record<Availability, string>> = {
  busy: 'obsazeno',
  free: 'volno',
  unknown: 'nevíme',
}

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
  return estimates.said.get(invitee.id)?.get(slotId) ?? 'unknown'
}

/**
 * What the voter's own calendar says, beside a date's time in the vote form (`13a`). `unknown`
 * stands only beside dates the calendar knows (`13i`), where a bare time would read as free.
 */
export const OWN_CALENDAR_LABELS: Readonly<Record<Availability, string>> = {
  busy: tied`váš kalendář: obsazeno`,
  free: tied`váš kalendář: volno`,
  unknown: tied`váš kalendář: nevíme`,
}

/** The choices _Vyplnit podle kalendáře_ makes: none at a date the calendar does not know. */
export function choicesByCalendar(
  calendar: ReadonlyMap<number, Availability>,
): { slotId: number; value: VoteValue }[] {
  return [...calendar].flatMap(([slotId, availability]): { slotId: number; value: VoteValue }[] =>
    availability === 'unknown' ? [] : [{ slotId, value: availability === 'free' ? 'yes' : 'no' }],
  )
}
