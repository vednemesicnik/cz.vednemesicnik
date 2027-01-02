import { pragueInstant } from './time.ts'

/**
 * What the app tells a guest outside the domain about a confirmed meeting (`product.md`
 * § Notifications): always how the meeting stands now against what the guest heard last, so
 * changes that met before an e-mail left are told at once, and one taken back is not told at all.
 */

/** A date with its end, on the Prague wall clock. */
export type NewsDate = { endsAt: Temporal.PlainDateTime; startsAt: Temporal.PlainDateTime }

/** When and where a confirmed meeting is; `place` is empty for a meeting without one. */
export type Arrangement = NewsDate & { place: string }

/** How a meeting stands for somebody who is to come to it. */
export type Standing =
  | { arrangement: Arrangement; kind: 'confirmed' }
  /** The organiser cancelled it; `date` is the one it had, `null` for none. */
  | { date: NewsDate | null; kind: 'cancelled' }
  /** It votes or waits for its date; `date` is the one deleted in the calendar, if any. */
  | { date: NewsDate | null; kind: 'open' }

/** One e-mail a guest was written: what it said, and whether it counts as heard. */
export type ToldNews = {
  /** It left, or is on its way; otherwise it may have been received all the same. */
  isHeard: boolean
} & (
  | { arrangement: Arrangement; kind: 'date-confirmed' | 'meeting-changed' }
  | { date: NewsDate; kind: 'date-dropped' }
  | { kind: 'cancellation' }
)

/** The e-mail a guest is to get. */
export type GuestNews =
  | { arrangement: Arrangement; kind: 'date-confirmed' }
  | { arrangement: Arrangement; before: Arrangement; kind: 'meeting-changed' }
  | { date: NewsDate; kind: 'date-dropped' }
  | { date: NewsDate; kind: 'cancellation' }

function isSameDate(one: NewsDate, other: NewsDate): boolean {
  return one.startsAt.equals(other.startsAt) && one.endsAt.equals(other.endsAt)
}

/** Whether the meeting stands as `told` said. */
function stillHolds(told: ToldNews, standing: Standing): boolean {
  switch (told.kind) {
    case 'cancellation':
      return standing.kind === 'cancelled'
    case 'date-dropped':
      return standing.kind === 'open'
    default:
      return (
        standing.kind === 'confirmed' &&
        isSameDate(told.arrangement, standing.arrangement) &&
        told.arrangement.place === standing.arrangement.place
      )
  }
}

/**
 * The e-mail the guest's knowledge is counted from: the last one they heard. When the meeting
 * stands as it said but a newer one that failed says otherwise, that one counts: it may have
 * arrived, and then the guest believes something that holds no more.
 */
function lastKnown(told: readonly ToldNews[], standing: Standing): ToldNews | null {
  let index = told.findIndex((each) => each.isHeard)
  let heard = told[index]
  if (heard === undefined) return null
  if (!stillHolds(heard, standing)) return heard
  return told.slice(0, index).find((each) => !stillHolds(each, standing)) ?? heard
}

/** Whether `date` has ended at `at`, so that nothing about it helps any more. */
export function isOver(date: NewsDate, at: Temporal.Instant): boolean {
  return Temporal.Instant.compare(pragueInstant(date.endsAt), at) <= 0
}

/**
 * What a guest is to be told at `at`, or `null` for nothing.
 *
 * @param told The guest's e-mails of this kind, the newest first.
 */
export function guestNews(
  standing: Standing,
  told: readonly ToldNews[],
  at: Temporal.Instant,
): GuestNews | null {
  let known = lastKnown(told, standing)
  switch (standing.kind) {
    case 'cancelled': {
      let { date } = standing
      let isTold = told.some((each) => each.kind === 'cancellation' && each.isHeard)
      return isTold || date === null || isOver(date, at) ? null : { date, kind: 'cancellation' }
    }
    case 'open': {
      if (known !== null && stillHolds(known, standing)) return null
      /* The date the guest knows, unless it is over. One never told a date may have it from Google. */
      let knownDate = known !== null && 'arrangement' in known ? known.arrangement : null
      let date = knownDate === null || isOver(knownDate, at) ? standing.date : knownDate
      return date === null || isOver(date, at)
        ? null
        : { date: { endsAt: date.endsAt, startsAt: date.startsAt }, kind: 'date-dropped' }
    }
    case 'confirmed': {
      let { arrangement } = standing
      if (isOver(arrangement, at)) return null
      if (known === null || !('arrangement' in known))
        return { arrangement, kind: 'date-confirmed' }
      return stillHolds(known, standing)
        ? null
        : { arrangement, before: known.arrangement, kind: 'meeting-changed' }
    }
  }
}

/** What of an arrangement changed; the place is `dropped` when no other took its turn. */
export type ArrangementChange = { isDateNew: boolean; place: 'dropped' | 'kept' | 'new' }

export function arrangementChange(before: Arrangement, now: Arrangement): ArrangementChange {
  let isPlaceKept = before.place === now.place
  return {
    isDateNew: !isSameDate(before, now),
    place: isPlaceKept ? 'kept' : now.place === '' ? 'dropped' : 'new',
  }
}
