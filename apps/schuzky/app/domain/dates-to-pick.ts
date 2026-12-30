import type { Meeting } from '../data/meetings.server.ts'
import {
  compareTotals,
  type NamedPerson,
  type OverviewColumn,
  type OverviewTable,
  slotsWithoutVote,
} from './votes.ts'

/** One date of the organiser's _Termíny_ (`40b`). */
export type DateToPick = {
  /** The date as the overview has it, with its counts and whether it leads. */
  column: OverviewColumn
  maybe: NamedPerson[]
  no: NamedPerson[]
  /** Everybody invited whose vote for this date is not there. */
  unvoted: number
  /** Who voted before this date was added and has said nothing of it yet (`13f`). */
  withoutVote: NamedPerson[]
}

/**
 * Dates that can still be picked first, each part by the rule of _Nejvíc Můžu_, and dates still
 * equal by time.
 */
function byRank(one: OverviewColumn, other: OverviewColumn): number {
  return (
    Number(one.hasBegun) - Number(other.hasBegun) ||
    compareTotals(one, other) ||
    Temporal.PlainDateTime.compare(one.startsAt, other.startsAt)
  )
}

/**
 * The dates the organiser picks from, the best first, with who does not suit each (`40b`). Both the
 * order and _Nejvíc Můžu_ come from the overview's own columns, so they never disagree with the
 * table. A calendar's estimate is no vote and counts nowhere here.
 */
export function datesToPick(
  meeting: Pick<Meeting, 'invitees' | 'slots' | 'votes'>,
  overview: OverviewTable,
): DateToPick[] {
  let missing = new Map(
    meeting.invitees.map((invitee) => [invitee.id, new Set(slotsWithoutVote(meeting, invitee))]),
  )
  return overview.columns.toSorted(byRank).map((column) => {
    let { slotId } = column
    let whoChose = (value: 'maybe' | 'no') =>
      overview.rows
        .filter((row) => row.cells.some((cell) => cell.slotId === slotId && cell.tone === value))
        .map(namedPerson)
    return {
      column,
      maybe: whoChose('maybe'),
      no: whoChose('no'),
      unvoted: overview.invited - column.yes - column.maybe - column.no,
      withoutVote: overview.rows
        .filter((row) => missing.get(row.inviteeId)?.has(slotId) === true)
        .map(namedPerson),
    }
  })
}

function namedPerson({ isAddress, name }: NamedPerson): NamedPerson {
  return { isAddress, name }
}
