/** The list of _Kdo pokračuje_ (`18a`–`18c`): its five filters, their order and their pages. */

import { type ActivityState, isWarned, type OverviewEntry } from './activity-overview.ts'
import { byPlace, ROSTER_PAGE_SIZE } from './roster.ts'

/** `?state=`, the first one without it. The first two wait on an editor, the others only report. */
export type ActivityFilter = 'not-asked' | 'outside' | 'staying' | 'unreachable' | 'waiting'

export const ACTIVITY_FILTERS: readonly ActivityFilter[] = [
  'waiting',
  'unreachable',
  'staying',
  'outside',
  'not-asked',
]

const FILTER_OF: Record<ActivityState['kind'], ActivityFilter> = {
  active: 'not-asked',
  dropped: 'outside',
  left: 'outside',
  'next-round': 'not-asked',
  'no-address': 'unreachable',
  returned: 'staying',
  staying: 'staying',
  'to-ask': 'waiting',
  unconfirmed: 'unreachable',
  waiting: 'waiting',
}

/** The two queues, which every answer shortens, stand whole (`18a`). */
const WHOLE: readonly ActivityFilter[] = ['waiting', 'unreachable']

/** Where the person stands. */
export function filterOf({ kind }: ActivityState): ActivityFilter {
  return FILTER_OF[kind]
}

function compareDays(
  one: Temporal.PlainDate | null,
  other: Temporal.PlainDate | null,
  isLatestFirst: boolean,
): number {
  if (one === null || other === null) return Number(one === null) - Number(other === null)
  let order = Temporal.PlainDate.compare(one, other)
  return isLatestFirst ? -order : order
}

function dropOf({ state }: OverviewEntry): Temporal.PlainDate | null {
  return state.kind === 'waiting' ? state.dropsFrom : null
}

function outsideSince({ state }: OverviewEntry): Temporal.PlainDate | null {
  if (state.kind === 'dropped') return state.outsideSince
  return state.kind === 'left' ? state.since : null
}

function compareIn(filter: ActivityFilter, one: OverviewEntry, other: OverviewEntry): number {
  switch (filter) {
    case 'waiting':
      return compareDays(dropOf(one), dropOf(other), false)
    case 'unreachable':
      return Number(one.roundId === null) - Number(other.roundId === null)
    case 'outside':
      return compareDays(outsideSince(one), outsideSince(other), true)
    default:
      return 0
  }
}

/** Everybody the filter shows: the most urgent first where it has any, then as the roster has them. */
export function listedEntries(
  entries: readonly OverviewEntry[],
  filter: ActivityFilter,
): OverviewEntry[] {
  return entries
    .filter(({ state }) => filterOf(state) === filter)
    .toSorted((one, other) => compareIn(filter, one, other) || byPlace(one.person, other.person))
}

export type ActivityListView = {
  counts: Record<ActivityFilter, number>
  /** The page shown, the last one where the page asked for is gone. */
  page: number
  pages: number
  shown: OverviewEntry[]
  /** The filters whose count waits on an editor: a final warning runs, or a round reaches nobody. */
  urgent: readonly ActivityFilter[]
}

/** One page of the list as the filter shows it. */
export function viewActivity(
  entries: readonly OverviewEntry[],
  { filter, page: asked }: { filter: ActivityFilter; page: number },
): ActivityListView {
  let lists = Object.fromEntries(
    ACTIVITY_FILTERS.map((each) => [each, listedEntries(entries, each)]),
  ) as Record<ActivityFilter, OverviewEntry[]>
  let listed = lists[filter]
  let size = WHOLE.includes(filter) ? Math.max(1, listed.length) : ROSTER_PAGE_SIZE
  let pages = Math.max(1, Math.ceil(listed.length / size))
  let page = Math.min(asked, pages)
  let isUrgent: Partial<Record<ActivityFilter, boolean>> = {
    unreachable: lists.unreachable.some(({ roundId }) => roundId !== null),
    waiting: lists.waiting.some(({ state }) => isWarned(state)),
  }
  return {
    counts: Object.fromEntries(
      ACTIVITY_FILTERS.map((each) => [each, lists[each].length]),
    ) as Record<ActivityFilter, number>,
    page,
    pages,
    shown: listed.slice((page - 1) * size, page * size),
    urgent: ACTIVITY_FILTERS.filter((each) => isUrgent[each] === true),
  }
}

/** Somebody whom only an answer keeps in the newsroom, and the first day outside it. */
export type WarnedPerson = { dropsFrom: Temporal.PlainDate; name: string }

/** Whom the final warning reached, the first one due first. */
export function warnedPeople(entries: readonly OverviewEntry[]): WarnedPerson[] {
  return listedEntries(entries, 'waiting').flatMap(({ person, state }) =>
    state.kind === 'waiting' && isWarned(state)
      ? [{ dropsFrom: state.dropsFrom, name: person.name }]
      : [],
  )
}
