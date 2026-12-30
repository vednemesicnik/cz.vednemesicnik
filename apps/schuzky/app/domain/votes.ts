import type { StatusTone } from '@vednemesicnik/ui/public/status-tag/component.tsx'
import { tied } from '@vednemesicnik/ui/public/typography.ts'
import type { VoteCellTone } from '@vednemesicnik/ui/public/vote-cell/component.tsx'

import type { Availability } from '../calendar/free-busy.server.ts'
import type { Meeting, MeetingInvitee, VoteValue } from '../data/meetings.server.ts'
import { dateHad } from './cancellation.ts'
import { estimateAt, estimatedSlots, type Estimates } from './estimate.ts'
import type { MeetingState } from './meeting-state.ts'
import { ESTIMATE_LABELS } from './public/estimate-words.ts'
import { calendarDate, calendarDay, pragueInstant, shortDay, untilDay, wallTime } from './time.ts'

/**
 * What a vote is and what each viewer may see of the votes (`product.md` § Votes and what stands
 * in for one, § Meeting states; `13a`, `13e`, `13f`).
 */

/** The three choices in the order every screen lists them. */
export const VOTE_VALUES: readonly VoteValue[] = ['yes', 'maybe', 'no']

export const VOTE_LABELS: Readonly<Record<VoteValue, string>> = {
  maybe: 'Když to bude nutné',
  no: 'Nemůžu',
  yes: 'Můžu',
}

/** A date left without a choice in a sent vote; the group's date names it (copy `jsp4qdwn`). */
export const MISSING_CHOICE_MESSAGE = tied`Vyberte jednu z možností.`

/** A vote's field for one date. */
export function choiceName(slotId: string): string {
  return `slot-${slotId}`
}

function isVoteValue(value: unknown): value is VoteValue {
  return value === 'yes' || value === 'maybe' || value === 'no'
}

export type Ballot =
  | { choices: Map<string, VoteValue>; ok: true }
  /** Some dates have no choice; the ones made are kept for the form drawn again. */
  | { choices: Map<string, VoteValue>; missing: Set<string>; ok: false }

/** Reads a sent vote: one choice for every date of the meeting, or the dates without one. */
export function readBallot(form: FormData, slotIds: readonly string[]): Ballot {
  let choices = new Map<string, VoteValue>()
  let missing = new Set<string>()
  for (let slotId of slotIds) {
    let value = form.get(choiceName(slotId))
    if (isVoteValue(value)) choices.set(slotId, value)
    else missing.add(slotId)
  }
  return missing.size === 0 ? { choices, ok: true } : { choices, missing, ok: false }
}

export type SlotTotals = { maybe: number; no: number; slotId: string; yes: number }

/** How many chose each answer for each date, in the meeting's order of dates. */
export function slotTotals(meeting: Pick<Meeting, 'slots' | 'votes'>): SlotTotals[] {
  return meeting.slots.map((slot) => {
    let totals: SlotTotals = { maybe: 0, no: 0, slotId: slot.id, yes: 0 }
    for (let vote of meeting.votes) {
      if (vote.slotId === slot.id) totals[vote.value] += 1
    }
    return totals
  })
}

/**
 * The dates _Nejvíc Můžu_ marks: the most _Můžu_, then the fewest _Nemůžu_, then the most _Když to
 * bude nutné_; dates still equal are all marked (`product.md`). Nothing is marked while no date has
 * a single _Můžu_.
 */
export function leadingSlots(totals: readonly SlotTotals[]): Set<string> {
  let best: SlotTotals | undefined
  for (let current of totals) {
    if (best === undefined || compareTotals(current, best) < 0) best = current
  }
  if (best === undefined || best.yes === 0) return new Set()
  let top = best
  return new Set(
    totals.filter((current) => compareTotals(current, top) === 0).map((current) => current.slotId),
  )
}

/**
 * The rule of _Nejvíc Můžu_ between two dates: negative when `one` leads `other`, 0 when they are
 * equal.
 */
export function compareTotals(one: SlotTotals, other: SlotTotals): number {
  return other.yes - one.yes || one.no - other.no || other.maybe - one.maybe
}

export type MeetingStatus = { detail?: string; label: string; tone: StatusTone }

/** The invitee whose page it is, if they are one. */
function inviteeOf(meeting: Meeting, email: string): MeetingInvitee | undefined {
  return meeting.invitees.find((invitee) => invitee.email === email)
}

/** The dates the invitee has not voted on since their vote: a date added after it (`13f`). */
export function slotsWithoutVote(
  meeting: Pick<Meeting, 'slots' | 'votes'>,
  invitee: MeetingInvitee,
): string[] {
  if (invitee.votedAt === null) return []
  let voted = new Set(
    meeting.votes.filter((vote) => vote.inviteeId === invitee.id).map((vote) => vote.slotId),
  )
  return meeting.slots.filter((slot) => !voted.has(slot.id)).map((slot) => slot.id)
}

/** What the tag needs to know of the one who looks. */
export type StatusViewer = {
  isOrganiser: boolean
  /** Dates without their choice since their vote (`13f`); `null` for somebody not invited. */
  slotsWithoutVote: number | null
  votedAt: Temporal.Instant | null
}

/**
 * What the meeting is for the one who looks (`product.md` § Meeting states): _Čeká na váš hlas_
 * for an invitee before their vote or with a new date, _Hlasuje se_ after it and for the organiser
 * (`13a`), and the tags of the later states. The meeting's page and the overview (`11a`) both ask
 * here, so a meeting has one tag wherever it is listed.
 */
export function statusFor(
  meeting: {
    cancelledAt: Temporal.Instant | null
    deadline: Temporal.PlainDate
    state: MeetingState
  },
  viewer: StatusViewer,
): MeetingStatus {
  let isOrganiser = viewer.isOrganiser
  let until = `do ${untilDay(meeting.deadline)}`
  switch (meeting.state) {
    case 'voting': {
      if (isOrganiser || viewer.slotsWithoutVote === null) {
        return { detail: until, label: 'Hlasuje se', tone: 'running' }
      }
      if (viewer.votedAt === null) {
        return { detail: until, label: 'Čeká na váš hlas', tone: 'waiting' }
      }
      let missing = viewer.slotsWithoutVote
      if (missing === 0) return { detail: until, label: 'Hlasuje se', tone: 'running' }
      let which = missing === 1 ? tied`u nového termínu` : tied`u nových termínů`
      return { detail: `${which}, ${until}`, label: 'Čeká na váš hlas', tone: 'waiting' }
    }
    case 'pick':
      return isOrganiser
        ? {
            detail: tied`hlasování skončilo ${calendarDay(meeting.deadline)}`,
            label: 'Vyberte termín',
            tone: 'waiting',
          }
        : { detail: calendarDay(meeting.deadline), label: 'Hlasování skončilo', tone: 'running' }
    case 'confirmed':
      return { label: 'Potvrzeno', tone: 'done' }
    case 'past':
      return { label: 'Proběhlo', tone: 'neutral' }
    case 'cancelled':
      return {
        detail: meeting.cancelledAt === null ? undefined : calendarDate(meeting.cancelledAt),
        label: 'Zrušeno',
        tone: 'neutral',
      }
  }
}

/** `statusFor` on the meeting's page, for the invitee `viewerEmail`. */
export function meetingStatusFor(meeting: Meeting, viewerEmail: string): MeetingStatus {
  let invitee = inviteeOf(meeting, viewerEmail)
  return statusFor(meeting, {
    isOrganiser: meeting.organiser === viewerEmail,
    slotsWithoutVote: invitee === undefined ? null : slotsWithoutVote(meeting, invitee).length,
    votedAt: invitee?.votedAt ?? null,
  })
}

/**
 * What the meeting is for a visitor through the open link (`17c`): _Čeká na váš hlas_ until the
 * deadline, as for an invitee before their vote.
 */
export function visitorStatusFor(meeting: Meeting): MeetingStatus {
  return { detail: `do ${untilDay(meeting.deadline)}`, label: 'Čeká na váš hlas', tone: 'waiting' }
}

export type OverviewCell = { label: string; slotId: string; tone: VoteCellTone }

export type OverviewRow = {
  cells: OverviewCell[]
  inviteeId: string
  /** The name is the person's address, since no name is known and the viewer may see it. */
  isAddress: boolean
  /** ⋯ _Odebrat…_ (`17h`): the organiser's, while voting, for who came through the open link. */
  isRemovable: boolean
  isViewer: boolean
  name: string
  /**
   * `vy · hlas zatím neodeslán`, `organizátor`, `bez hlasu · odhad`, `bez účtu · bez hlasu`,
   * `bez účtu · přes odkaz`; empty when nothing. A guest shown as _Host_ has no `bez účtu`.
   */
  note: string
}

export type OverviewColumn = SlotTotals & {
  /** The label over the confirmed date's column, which is tinted in place of the leading ones. */
  chosenLabel: string | null
  /** The date has begun: it can no longer be picked, and it never leads (`14b`). */
  hasBegun: boolean
  isLeading: boolean
  startsAt: Temporal.PlainDateTime
}

/**
 * The confirmed date's column (`14e`): the proposed date its event last stood on, until moved or until
 * the meeting is cancelled (`14v`).
 */
export const CHOSEN_LABELS = { chosen: 'Vybraný termín', moved: 'Původně vybraný' }

/** The votes the viewer may see. */
export type OverviewTable = {
  columns: OverviewColumn[]
  /** Some cell stands in for a vote with what a calendar says, or with _nevíme_. */
  hasEstimates: boolean
  /** Some of them is _nevíme_ only because that person's calendar did not answer (`13j`). */
  isCalendarSilent: boolean
  invited: number
  /** A date that has begun would lead without the rule that only dates ahead count (`14b`). */
  isBegunSkipped: boolean
  /** The votes are hidden from the others and the viewer is the organiser (`14a`). */
  isOnlyOrganiserSees: boolean
  kind: 'table'
  rows: OverviewRow[]
  voted: number
}

export type Overview =
  /** The organiser hid the votes and the viewer is not the organiser (`13e`). */
  { kind: 'hidden' } | OverviewTable

/**
 * One cell of the overview: the invitee's choice, or what stands in for it, their calendar's
 * estimate or _bez hlasu_.
 */
function overviewCell(
  meeting: Meeting,
  invitee: MeetingInvitee,
  slotId: string,
  estimate: Availability | null,
): OverviewCell {
  let vote = meeting.votes.find((each) => each.inviteeId === invitee.id && each.slotId === slotId)
  if (vote !== undefined) return { label: VOTE_LABELS[vote.value], slotId, tone: vote.value }
  if (estimate !== null) return { label: ESTIMATE_LABELS[estimate], slotId, tone: estimate }
  return { label: 'bez hlasu', slotId, tone: 'unknown' }
}

function rowNote(
  meeting: Meeting,
  invitee: MeetingInvitee,
  isViewer: boolean,
  isOrganiserViewing: boolean,
  isUnnamedGuest: boolean,
  isEstimateKnown: boolean,
): string {
  let parts: string[] = []
  if (isViewer) parts.push('vy')
  if (invitee.email === meeting.organiser) parts.push('organizátor')
  /* A guest shown as _Host_ has that said already (copy 8jauaxha). */
  if (invitee.kind === 'guest' && !isUnnamedGuest) parts.push('bez účtu')
  /* Who came through the open link, for the organiser, who did not invite them (`17h`). */
  if (isOrganiserViewing && invitee.arrivedVia === 'open-link') parts.push('přes odkaz')
  /* A cancelled meeting takes no vote any more, so nobody's is still to come (`14v`). */
  let isAwaited = isViewer && meeting.state !== 'cancelled'
  if (invitee.votedAt === null) parts.push(isAwaited ? 'hlas zatím neodeslán' : 'bez hlasu')
  if (isEstimateKnown && !isViewer) parts.push('odhad')
  return parts.join(' · ')
}

/** What stands in place of a guest's address for anybody but the organiser (copy 8jauaxha). */
export const UNNAMED_GUEST = 'Host'

/**
 * Whether a viewer may see the others' votes, and how many voted: always the organiser, anybody
 * else only while the organiser has not hidden them (`12a`, `13e`).
 */
export function canSeeVotes(areVotesVisible: boolean, isOrganiser: boolean): boolean {
  return isOrganiser || areVotesVisible
}

/**
 * What the viewer may see of the others' votes (`13a`, `13e`). _Nejvíc Můžu_ marks only dates
 * that have not begun, and a confirmed meeting tints its chosen date instead
 * (`14b`, `14e`). A cancelled meeting has nothing to pick, so it tints only the date it had, if
 * any (`14v`). With the votes hidden, nobody but
 * the organiser gets a single vote from here: the page draws only what this returns. Who came
 * through the open link stands last, in the order they joined (`17h`).
 *
 * A guest's address is the organiser's alone (`17c`): to anybody else a guest without a name is
 * _Host_, and to a visitor of the open link a member without a name stands as their address on
 * the domain, the association's own.
 *
 * @param viewerEmail - The invitee looking, or `null` for a visitor of the open link.
 * @param estimates - What the calendars say of those without a vote; `null` for a guest and for a
 *   visitor, who never see any of it (`security.md` § Calendar data).
 */
export function overviewFor(
  meeting: Meeting,
  viewerEmail: string | null,
  organiserName: string,
  at: Temporal.Instant,
  estimates: Estimates | null,
): Overview {
  let isOrganiser = viewerEmail !== null && meeting.organiser === viewerEmail
  if (!canSeeVotes(meeting.areVotesVisible, isOrganiser)) return { kind: 'hidden' }

  let totals = slotTotals(meeting)
  let begun = new Set(
    meeting.slots
      .filter((slot) => Temporal.Instant.compare(pragueInstant(slot.startsAt), at) <= 0)
      .map((slot) => slot.id),
  )
  let isCancelled = meeting.state === 'cancelled'
  let confirmed = meeting.confirmedEvent
  let isSettled = confirmed !== null && (meeting.state === 'confirmed' || meeting.state === 'past')
  let isChoosing = !isCancelled && !isSettled
  let chosenSlot = isCancelled ? dateHad(meeting)?.slotId : isSettled ? confirmed?.slotId : null
  let chosenLabel =
    isCancelled || confirmed?.isMoved === true ? CHOSEN_LABELS.moved : CHOSEN_LABELS.chosen
  let leading = isChoosing
    ? leadingSlots(totals.filter((total) => !begun.has(total.slotId)))
    : new Set<string>()
  let leadingOfAll = leadingSlots(totals)
  let columns = meeting.slots.map((slot, index) => ({
    ...totals[index]!,
    chosenLabel: chosenSlot === slot.id ? chosenLabel : null,
    hasBegun: begun.has(slot.id),
    isLeading: leading.has(slot.id),
    startsAt: slot.startsAt,
  }))
  let estimated = new Set(estimatedSlots(meeting, at).map((slot) => slot.id))
  /* For every invitee, what stands in for their vote at each date, in the dates' order. */
  let standIns = new Map(
    meeting.invitees.map((invitee) => [
      invitee.id,
      meeting.slots.map((slot) => estimateAt(estimates, invitee, slot.id, estimated)),
    ]),
  )
  let invited = meeting.invitees.filter((invitee) => invitee.arrivedVia === 'invitation')
  let joined = meeting.invitees.filter((invitee) => invitee.arrivedVia === 'open-link')
  let rows = [...invited, ...joined].map((invitee): OverviewRow => {
    let isViewer = invitee.email === viewerEmail
    let isUnnamedGuest =
      !isOrganiser && !isViewer && invitee.kind === 'guest' && invitee.name === null
    let fallback = isUnnamedGuest ? UNNAMED_GUEST : invitee.email
    let name = invitee.email === meeting.organiser ? organiserName : (invitee.name ?? fallback)
    let own = standIns.get(invitee.id) ?? []
    let isEstimateKnown = own.some((standIn) => standIn === 'busy' || standIn === 'free')
    return {
      cells: meeting.slots.map((slot, index) =>
        overviewCell(meeting, invitee, slot.id, own[index] ?? null),
      ),
      inviteeId: invitee.id,
      isAddress: name === invitee.email,
      isRemovable: isOrganiser && meeting.state === 'voting' && invitee.arrivedVia === 'open-link',
      isViewer,
      name,
      note: rowNote(meeting, invitee, isViewer, isOrganiser, isUnnamedGuest, isEstimateKnown),
    }
  })
  return {
    columns,
    hasEstimates: [...standIns.values()].flat().some((standIn) => standIn !== null),
    isCalendarSilent: [...(estimates?.silent ?? [])].some(
      (inviteeId) => standIns.get(inviteeId)?.includes('unknown') === true,
    ),
    invited: meeting.invitees.length,
    isBegunSkipped: isChoosing && [...leadingOfAll].some((slotId) => begun.has(slotId)),
    isOnlyOrganiserSees: !meeting.areVotesVisible,
    kind: 'table',
    rows,
    voted: meeting.invitees.filter((invitee) => invitee.votedAt !== null).length,
  }
}

/**
 * Whether the tie sentence stands under the organiser's dates (`40b`): another date has as
 * many _Můžu_ as a leading one but lost on _Nemůžu_ or _Když to bude nutné_. With every such date
 * leading, nothing was decided by the rule, and nothing is said.
 */
export function isTieBroken(columns: readonly OverviewColumn[]): boolean {
  let top = columns.find((column) => column.isLeading)
  if (top === undefined) return false
  /* A begun date never leads, so it lost to nothing by the tie rule. */
  return columns.some((column) => !column.isLeading && !column.hasBegun && column.yes === top.yes)
}

/** An invitee as the organiser reads them: a name, or the address where no name is known. */
export type NamedPerson = Pick<OverviewRow, 'isAddress' | 'name'>

/** Who has not voted, for the organiser's _Bez hlasu_ (`40b`): accounts first, then guests. */
export type WithoutVote = { domain: NamedPerson[]; guests: NamedPerson[] }

/**
 * The invitees without a vote but the organiser, each by name or else by address, in the order
 * they were invited: the reminder goes to exactly them.
 */
export function withoutVote(meeting: Pick<Meeting, 'invitees' | 'organiser'>): WithoutVote {
  let waiting = meeting.invitees.filter(
    (invitee) => invitee.votedAt === null && invitee.email !== meeting.organiser,
  )
  let nameOf = (invitee: MeetingInvitee): NamedPerson => ({
    isAddress: invitee.name === null,
    name: invitee.name ?? invitee.email,
  })
  return {
    domain: waiting.filter((invitee) => invitee.kind === 'domain').map(nameOf),
    guests: waiting.filter((invitee) => invitee.kind === 'guest').map(nameOf),
  }
}

/** One date of the folded _Váš hlas_ line (`14a`, `13g`). */
export type OwnVotePart = {
  /** _Můžu_, _Nemůžu_, _Když to bude nutné_, or _bez hlasu_ for a date added since (`13f`). */
  choice: string
  /** `út 1. 12.`, with the time when another date falls on the same day. */
  day: string
  isWithoutVote: boolean
}

/** The dates of `inviteeId`'s sent vote, as the folded line reads them, in the dates' order. */
export function ownVoteParts(
  meeting: Pick<Meeting, 'slots' | 'votes'>,
  inviteeId: string,
): OwnVotePart[] {
  let days = meeting.slots.map((slot) => slot.startsAt.toPlainDate().toString())
  return meeting.slots.map((slot, index) => {
    let date = slot.startsAt.toPlainDate()
    let isShared = days.filter((day) => day === days[index]).length > 1
    let vote = meeting.votes.find((each) => each.inviteeId === inviteeId && each.slotId === slot.id)
    return {
      choice: vote === undefined ? 'bez hlasu' : VOTE_LABELS[vote.value],
      day: isShared ? `${shortDay(date)} ${wallTime(slot.startsAt)}` : shortDay(date),
      isWithoutVote: vote === undefined,
    }
  })
}
