import type { ConfirmedEvent } from '../data/calendar-events.server.ts'
import type { Meeting } from '../data/meetings.server.ts'
import { ABANDONED_AFTER_DAYS, lastProposedEnd } from './abandonment.ts'
import { pragueInstant } from './time.ts'

/**
 * When a meeting's guest links stop holding (`security.md` § Guests and their links): the end of
 * the confirmed date as the calendar holds it, moved or not, or 14 days after a cancellation or
 * after the last proposed date, whose links the app's own cancellation then leaves ended. Nothing of it is stored; it follows from the meeting each time a
 * link is opened.
 */

/** Why a link no longer holds, as `10c`'s card says it. */
export type LinkEnding =
  | { reason: 'cancelled' }
  /** The meeting took place; `day` is the day it did. */
  | { day: Temporal.PlainDate; reason: 'past' }
  /** Voting ended 14 days ago and nobody confirmed or cancelled the meeting. */
  | { reason: 'voting-over' }

export type GuestLinkEnd =
  | { endsAt: Temporal.Instant; status: 'open' }
  | { ending: LinkEnding; status: 'ended' }

/** Days a link outlives a cancellation. */
export const CANCELLED_LINK_DAYS = 14

type EndingMeeting = Pick<Meeting, 'deadline' | 'durationMinutes' | 'slots' | 'state'> & {
  cancelledAt?: Temporal.Instant | null
  confirmedEvent?: Pick<ConfirmedEvent, 'endsAt'> | null
  isAbandoned?: boolean
}

/** Whether the meeting's guest links still hold at `at`, and until when or why not. */
export function guestLinkEnd(meeting: EndingMeeting, at: Temporal.Instant): GuestLinkEnd {
  let isSettled = meeting.state === 'confirmed' || meeting.state === 'past'
  let end = (isSettled ? meeting.confirmedEvent?.endsAt : null) ?? lastProposedEnd(meeting)
  let day = end.toPlainDate()
  switch (meeting.state) {
    case 'cancelled': {
      let endsAt = meeting.cancelledAt?.add({ hours: CANCELLED_LINK_DAYS * 24 })
      return meeting.isAbandoned !== true &&
        endsAt !== undefined &&
        Temporal.Instant.compare(at, endsAt) < 0
        ? { endsAt, status: 'open' }
        : { ending: { reason: 'cancelled' }, status: 'ended' }
    }
    case 'past':
      return { ending: { day, reason: 'past' }, status: 'ended' }
    case 'confirmed': {
      let endsAt = pragueInstant(end)
      return Temporal.Instant.compare(at, endsAt) < 0
        ? { endsAt, status: 'open' }
        : { ending: { day, reason: 'past' }, status: 'ended' }
    }
    case 'pick':
    case 'voting': {
      let endsAt = pragueInstant(end.add({ days: ABANDONED_AFTER_DAYS }))
      return Temporal.Instant.compare(at, endsAt) < 0
        ? { endsAt, status: 'open' }
        : { ending: { reason: 'voting-over' }, status: 'ended' }
    }
  }
}
