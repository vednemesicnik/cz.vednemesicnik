import type { Availability, FreeBusy } from '../../calendar/free-busy.server.ts'
import type { Meeting, MeetingInvitee } from '../../data/meetings.server.ts'
import {
  type Estimates,
  estimatedSlots,
  isEstimated,
  type KnownAvailability,
  slotPeriod,
} from '../../domain/estimate.ts'
import { canSeeVotes } from '../../domain/votes.ts'
import type { Viewer } from './meeting-page.tsx'

/** What the calendars say, as far as the one who looks may see it. */
export type CalendarEstimates = {
  /** For the overview; `null` for anybody but a member on the domain. */
  estimates: Estimates | null
  /** What the viewer's own calendar says, at the dates it knows, for their vote form. */
  own: ReadonlyMap<number, KnownAvailability>
}

function isKnown(entry: [number, Availability]): entry is [number, KnownAvailability] {
  return entry[1] !== 'unknown'
}

export type EstimatesFor = ReturnType<typeof createEstimatesFor>

const NOTHING: CalendarEstimates = { estimates: null, own: new Map() }

/**
 * Asks the calendars for a meeting's page (`security.md` § Calendar data). Who sees an estimate is
 * decided by how the viewer got in, never by an address: a guest's cookie leads to an invitee with
 * an e-mail too. For a guest no calendar is asked at all.
 */
export function createEstimatesFor({ freeBusy }: { freeBusy: Pick<FreeBusy, 'at'> }) {
  return async function estimatesFor({
    at,
    invitee,
    isFormShown,
    meeting,
    viewer,
  }: {
    at: Temporal.Instant
    /** The viewer's own row. */
    invitee: MeetingInvitee
    isFormShown: boolean
    meeting: Meeting
    viewer: Pick<Viewer, 'kind'>
  }): Promise<CalendarEstimates> {
    if (viewer.kind !== 'domain') return NOTHING
    let slots = estimatedSlots(meeting, at)
    let isOrganiser = invitee.email === meeting.organiser
    let estimated = canSeeVotes(meeting.areVotesVisible, isOrganiser)
      ? meeting.invitees.filter(isEstimated)
      : []
    let hasOwn = isFormShown && invitee.kind === 'domain'
    let people = hasOwn ? [...estimated, invitee] : estimated
    if (people.length === 0 || slots.length === 0) return { estimates: new Map(), own: new Map() }

    let { availability } = await freeBusy.at(
      people.map((person) => person.email),
      slots.map((slot) => slotPeriod(slot.startsAt, meeting.durationMinutes)),
    )
    let of = (person: MeetingInvitee) => {
      let said = availability.get(person.email)
      return new Map<number, Availability>(
        slots.map((slot, index) => [slot.id, said?.[index] ?? 'unknown']),
      )
    }
    return {
      estimates: new Map(estimated.map((person) => [person.id, of(person)])),
      own: new Map([...(hasOwn ? of(invitee) : [])].filter(isKnown)),
    }
  }
}
