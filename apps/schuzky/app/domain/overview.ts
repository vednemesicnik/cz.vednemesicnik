import { NBSP, tied } from '@vednemesicnik/ui/public/typography.ts'

import type { MeetingSummary } from '../data/meetings.server.ts'
import { calendarDay, longDay, shortDay, untilDay, wallTime } from './time.ts'
import { canSeeVotes, type MeetingStatus, statusFor } from './votes.ts'

/**
 * What the overview (`11a`–`11c`) and the archive (`11d`) say of each meeting, for the one who
 * looks (`product.md` § Meeting states).
 */

/** The overview's groups, in the order they stand (`11a`); `archive` is `11d`'s alone. */
export type OverviewGroup = 'archive' | 'confirmed' | 'searching' | 'waiting'

export const GROUP_ORDER: readonly Exclude<OverviewGroup, 'archive'>[] = [
  'waiting',
  'searching',
  'confirmed',
]

/* The archive's name (`11d`): the panel item, the page title and the meeting page's parent link
   say it word for word, so the reader knows where they are and where they go back to. */
export const ARCHIVE_TITLE = 'Proběhlé a zrušené'

export const GROUP_TITLES: Readonly<Record<Exclude<OverviewGroup, 'archive'>, string>> = {
  confirmed: 'Potvrzené',
  searching: 'Hledá se termín',
  waiting: 'Čeká na vás',
}

export type OverviewEntry = {
  group: OverviewGroup
  key: string
  /** The line under the title on a computer. */
  line: string
  /** Why the app cancelled the meeting by itself (`11d`); `null` for any other. */
  note: string | null
  /** The same line on a phone (`11c`): shorter dates, _Organizujete_ without _vy_. */
  phoneLine: string
  status: MeetingStatus
  title: string
}

/** Where a confirmed meeting's event is, as its row says (`11a`, `11d`). */
const CALENDAR_NAME = tied`v kalendáři spolku`

/** Why a meeting is in the archive that nobody cancelled (`11d`). */
export const ABANDONED_NOTE = tied`Do 14 dnů po posledním navrženém termínu nebyl žádný termín potvrzen.`

/** Why a meeting is back with its organiser: its event was deleted (`11f`; copy `qid6ne56`). */
export const DELETED_EVENT = { line: tied`událost smazaná v kalendáři`, phone: 'událost smazána' }

/** _1 termín_, _3 termíny_, _6 termínů_. */
export function dateCount(count: number): string {
  if (count === 1) return '1 termín'
  if (count >= 2 && count <= 4) return `${count} termíny`
  return `${count} termínů`
}

/** _1 navržený termín_, _4 navržené termíny_, _5 navržených termínů_ (`11d`). */
export function proposedCount(count: number): string {
  if (count === 1) return '1 navržený termín'
  if (count >= 2 && count <= 4) return `${count} navržené termíny`
  return `${count} navržených termínů`
}

/** The group follows from the tag's tone: who is on the move (`11a`). */
function groupOf(status: MeetingStatus): OverviewGroup {
  if (status.tone === 'waiting') return 'waiting'
  if (status.tone === 'running') return 'searching'
  if (status.tone === 'done') return 'confirmed'
  return 'archive'
}

function line(...parts: (string | null)[]): string {
  return parts.filter((part) => part !== null).join(' · ')
}

/** `středa 18. listopadu, 17:00–18:00`, and `st 18. 11. 17:00–18:00` on a phone (`11f`). */
function dateTexts({ endsAt, startsAt }: NonNullable<MeetingSummary['confirmed']>): {
  phoneWhen: string
  when: string
} {
  let day = startsAt.toPlainDate()
  let window = `${wallTime(startsAt)}–${wallTime(endsAt)}`
  return { phoneWhen: `${shortDay(day)} ${window}`, when: `${longDay(day)}, ${window}` }
}

/**
 * One meeting as the overview or the archive lists it for `viewerEmail`, every form of its line
 * as `11f` tabulates them. The tag is the one the
 * meeting's page shows (`statusFor`), and the group follows from its tone: what waits on the
 * viewer, what is still being agreed, what is settled, and the archive for the rest. _hlasovalo X z Y_ obeys the hidden votes
 * (`13e`): only the organiser sees it then, and a row that asks for a vote never has it.
 */
export function overviewEntry(summary: MeetingSummary, viewerEmail: string): OverviewEntry {
  let isOrganiser = summary.organiser === viewerEmail
  let status = statusFor(summary, {
    isOrganiser,
    slotsWithoutVote: summary.slotsWithoutVote,
    votedAt: summary.votedAt,
  })
  let who = isOrganiser ? 'Organizujete vy' : summary.organiserName
  let phoneWho = isOrganiser ? 'Organizujete' : summary.organiserName
  let tally = canSeeVotes(summary.areVotesVisible, isOrganiser)
    ? tied`hlasovalo ${summary.voted} z ${summary.invited}`
    : null
  let dates = dateCount(summary.slots)
  let entry = {
    group: groupOf(status),
    key: summary.key,
    note: null,
    status,
    title: summary.title,
  }

  switch (summary.state) {
    case 'voting': {
      let until = tied`do ${untilDay(summary.deadline)}`
      /* Whole on a phone's second line when it does not fit the first (`11c`). */
      let phoneUntil = `do ${shortDay(summary.deadline)} včetně`.replaceAll(' ', NBSP)
      if (isOrganiser) {
        return {
          ...entry,
          line: line(who, dates, tally, until),
          phoneLine: line(phoneWho, tally, phoneUntil),
        }
      }
      if (summary.votedAt === null) {
        return {
          ...entry,
          line: line(who, dates, tied`hlasujte ${until}`),
          phoneLine: line(phoneWho, phoneUntil),
        }
      }
      if (summary.slotsWithoutVote > 0) {
        /* Why the tag asks again: kept on the phone too, where _hlasujte_ goes. */
        let which = summary.slotsWithoutVote === 1 ? tied`u nového termínu` : tied`u nových termínů`
        return {
          ...entry,
          line: line(who, dates, `hlasujte ${which} ${until}`),
          phoneLine: line(phoneWho, `${which} ${phoneUntil}`),
        }
      }
      /* A phone line is never the name alone: without the tally, the deadline stands in. */
      return {
        ...entry,
        line: line(who, dates, tally, 'váš hlas je odeslaný'),
        phoneLine: line(phoneWho, tally ?? phoneUntil),
      }
    }
    case 'pick': {
      if (isOrganiser && summary.hasDeletedEvent) {
        return {
          ...entry,
          line: line(who, tally, DELETED_EVENT.line),
          phoneLine: line(phoneWho, DELETED_EVENT.phone),
        }
      }
      if (isOrganiser) {
        return {
          ...entry,
          line: line(who, tally, tied`hlasování skončilo ${calendarDay(summary.deadline)}`),
          phoneLine: line(phoneWho, tally),
        }
      }
      let next = 'termín vybírá organizátor'
      return {
        ...entry,
        line: line(who, tally, next),
        phoneLine: line(phoneWho, tally ?? next),
      }
    }
    case 'confirmed':
    case 'past': {
      if (summary.confirmed === null) return { ...entry, line: who, phoneLine: phoneWho }
      let { phoneWhen, when } = dateTexts(summary.confirmed)
      return {
        ...entry,
        line: line(when, who, CALENDAR_NAME),
        phoneLine: line(phoneWhen, phoneWho),
      }
    }
    case 'cancelled': {
      /* By the date it had, as people remember it; the tag says it was cancelled (`11d`). */
      if (summary.confirmed !== null) {
        let { phoneWhen, when } = dateTexts(summary.confirmed)
        return { ...entry, line: line(when, who), phoneLine: line(phoneWhen, phoneWho) }
      }
      let proposed = proposedCount(summary.slots)
      return {
        ...entry,
        line: line(proposed, who),
        note: summary.isAbandoned ? ABANDONED_NOTE : null,
        phoneLine: line(proposed, phoneWho),
      }
    }
  }
}

/** How many meetings wait on the viewer: the number beside _Schůzky_ in the panel. */
export function waitingCount(summaries: readonly MeetingSummary[], viewerEmail: string): number {
  return summaries.filter((summary) => overviewEntry(summary, viewerEmail).group === 'waiting')
    .length
}

/**
 * What Portál's card says of the viewer's meetings: the panel's count, and the last day of voting
 * nearest to come among those that wait for the viewer's vote. A meeting whose date the organiser
 * has to pick has no deadline, so it counts but adds no day.
 */
export function portalWaiting(
  summaries: readonly MeetingSummary[],
  viewerEmail: string,
): { count: number; dueOn: Temporal.PlainDate | null } {
  let waiting = summaries.filter(
    (summary) => overviewEntry(summary, viewerEmail).group === 'waiting',
  )
  let dueOn: Temporal.PlainDate | null = null
  for (let summary of waiting) {
    if (summary.state !== 'voting') continue
    if (dueOn === null || Temporal.PlainDate.compare(summary.deadline, dueOn) < 0) {
      dueOn = summary.deadline
    }
  }
  return { count: waiting.length, dueOn }
}
