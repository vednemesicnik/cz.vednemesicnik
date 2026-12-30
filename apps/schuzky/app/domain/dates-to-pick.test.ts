import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Meeting, MeetingInvitee, Vote } from '../data/meetings.server.ts'
import { type DateToPick, datesToPick } from './dates-to-pick.ts'
import type { Estimates } from './estimate.ts'
import { leadingSlots, overviewFor, type OverviewTable, slotTotals } from './votes.ts'

const ORGANISER = 'jakub.novak@vednemesicnik.test'
const VOTED_AT = Temporal.Instant.from('2026-11-20T09:00:00Z')
/* Before any of the fixtures' dates begins. */
const BEFORE = Temporal.Instant.from('2026-11-25T09:00:00Z')

type Choice = Vote['value'] | null

/** One letter per date: _y_, _m_, _n_, or `-` for no vote on it. */
const CHOICES: Readonly<Record<string, Choice>> = { '-': null, m: 'maybe', n: 'no', y: 'yes' }

/**
 * A meeting whose dates are the days of December from the 1st, voted on by `ballots`, one string
 * per person from the organiser on, an empty one for somebody who has not voted.
 */
function voted(ballots: string[], dates = ballots[0]?.length ?? 0): Meeting {
  let invitees = ballots.map((ballot, index): MeetingInvitee => {
    let email = index === 0 ? ORGANISER : `clen-${index}@vednemesicnik.test`
    return {
      arrivedVia: 'invitation',
      email,
      id: `i${index}`,
      kind: 'domain',
      name: index === 0 ? 'Jakub Novák' : `Člen ${index}`,
      promptDismissedAt: null,
      viaGroup: null,
      votedAt: ballot === '' ? null : VOTED_AT,
    }
  })
  let slots = Array.from({ length: dates }, (_, index) => ({
    id: `s${index}`,
    startsAt: Temporal.PlainDateTime.from('2026-12-01T18:00').add({ days: index }),
  }))
  let votes = ballots.flatMap((ballot, index) =>
    [...ballot].flatMap((letter, slot): Vote[] => {
      let value = CHOICES[letter] ?? null
      return value === null ? [] : [{ inviteeId: `i${index}`, slotId: `s${slot}`, value }]
    }),
  )
  return {
    areVotesVisible: true,
    cancelledAt: null,
    confirmedEvent: null,
    createdAt: VOTED_AT,
    deadline: Temporal.PlainDate.from('2026-11-27'),
    deletedEvent: null,
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    invitees,
    isAbandoned: false,
    key: 'abc',
    openLink: null,
    organiser: ORGANISER,
    place: '',
    slots,
    state: 'voting',
    title: 'Redakční rada · prosinec',
    votes,
  }
}

function tableOf(
  meeting: Meeting,
  at: Temporal.Instant,
  estimates: Estimates | null = null,
): OverviewTable {
  let overview = overviewFor(meeting, ORGANISER, 'Jakub Novák', at, estimates)
  assert.equal(overview.kind, 'table')
  return overview as OverviewTable
}

function ranked(meeting: Meeting, at = BEFORE): DateToPick[] {
  return datesToPick(meeting, tableOf(meeting, at))
}

function order(dates: DateToPick[]): string {
  return dates.map((date) => date.column.slotId).join(' ')
}

function names(people: { name: string }[]): string {
  return people.map((person) => person.name).join(', ')
}

describe('datesToPick (40b)', () => {
  it('puts more Můžu first, then fewer Nemůžu, then more Když to bude nutné', () => {
    assert.equal(order(ranked(voted(['ny', 'yy']))), 's1 s0')
    assert.equal(order(ranked(voted(['ny', 'ym']))), 's1 s0')
    assert.equal(order(ranked(voted(['yy', '-m']))), 's1 s0')
  })

  it('leaves dates that are equal by time, a full tie included', () => {
    let dates = ranked(voted(['yyn', 'yyy']))
    assert.equal(order(dates), 's0 s1 s2')
    assert.deepEqual(
      dates.map((date) => date.column.isLeading),
      [true, true, false],
    )
    assert.equal(order(ranked(voted(['', '', ''], 3))), 's0 s1 s2')
  })

  it('has the dates Nejvíc Můžu marks first, whatever was voted', () => {
    let ballots = ['y', 'm', 'n', '-'].flatMap((one) =>
      ['y', 'm', 'n', '-'].flatMap((two) => ['y', 'm', 'n', '-'].map((three) => one + two + three)),
    )
    for (let one of ballots) {
      for (let two of ballots) {
        let meeting = voted([one, two])
        let leading = leadingSlots(slotTotals(meeting))
        let dates = ranked(meeting)
        let first = dates.slice(0, leading.size).map((date) => date.column.slotId)
        assert.deepEqual(new Set(first), leading, `${one} ${two}`)
        assert.deepEqual(
          dates.filter((date) => date.column.isLeading).map((date) => date.column.slotId),
          first,
          `${one} ${two}`,
        )
      }
    }
  })

  it('puts a date that has begun last, with the most Můžu too', () => {
    let meeting = voted(['yyn', 'yny'])
    let afterFirst = Temporal.Instant.from('2026-12-01T20:00:00Z')
    let dates = ranked(meeting, afterFirst)
    assert.equal(order(dates), 's1 s2 s0')
    assert.equal(dates.at(-1)?.column.hasBegun, true)
  })

  it('names who chose Nemůžu and Když to bude nutné, and counts who has not voted', () => {
    let [date] = ranked(voted(['n', 'm', 'y', 'n', '']))
    assert.equal(names(date!.no), 'Jakub Novák, Člen 3')
    assert.equal(names(date!.maybe), 'Člen 1')
    assert.equal(date!.unvoted, 1)
    assert.deepEqual(date!.withoutVote, [])
  })

  it('names at a date added later who voted before it, and nobody who has not voted', () => {
    let [first, added] = ranked(voted(['yy', 'y-', 'n-', '']))
    assert.deepEqual(first!.withoutVote, [])
    assert.equal(names(added!.withoutVote), 'Člen 1, Člen 2')
    assert.equal(added!.unvoted, 3)
  })

  it('counts no estimate from a calendar', () => {
    let meeting = voted(['y', ''])
    let busy: Estimates = {
      said: new Map([['i1', new Map([['s0', 'busy']])]]),
      silent: new Set(),
    }
    let overview = tableOf(meeting, BEFORE, busy)
    assert.equal(overview.rows[1]?.cells[0]?.tone, 'busy')
    let [date] = datesToPick(meeting, overview)
    assert.deepEqual([date!.no, date!.maybe, date!.unvoted], [[], [], 1])
  })
})
