import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { ActivityReason } from './activity.ts'
import type { ActivityStep } from './activity-ladder.ts'
import {
  activityOverview,
  type ActivityState,
  isWarned,
  type OverviewNotice,
  type OverviewRound,
} from './activity-overview.ts'
import type { RosterPerson } from './roster.ts'

const date = (value: string) => Temporal.PlainDate.from(value)
const at = (value: string) => Temporal.Instant.from(`${value}T07:00:00Z`)

const BEGINS_ON = date('2027-09-01')
const EMAIL = 'eva@external.test'

function person(rest: Partial<RosterPerson> = {}): RosterPerson {
  return {
    cameOn: null,
    changedAt: at('2025-01-01'),
    changedBy: null,
    emails: [EMAIL],
    id: 'eva',
    isInNewsroom: true,
    joinedOn: null,
    leftOn: null,
    name: 'Eva Adamová',
    roles: [],
    ...rest,
  }
}

function round(rest: Partial<OverviewRound> = {}): OverviewRound {
  return {
    askedOn: date('2027-09-01'),
    beginsOn: BEGINS_ON,
    endedAt: null,
    id: 'round',
    notices: [notice('question', '2027-09-01')],
    outcome: null,
    personId: 'eva',
    ...rest,
  }
}

function notice(step: ActivityStep, writtenOn: string, sentOn: string | null = writtenOn) {
  return {
    email: EMAIL,
    sentOn: sentOn === null ? null : date(sentOn),
    step,
    writtenOn: date(writtenOn),
  } satisfies OverviewNotice
}

function entryOf(
  today: string,
  {
    active = {},
    ...given
  }: {
    active?: Record<string, ActivityReason>
    person?: RosterPerson
    round?: OverviewRound | null
  } = {},
) {
  let run = given.round === undefined ? round() : given.round
  return activityOverview({
    activeIn: (beginsOn) =>
      new Map(
        Object.entries(active)
          .filter(([key]) => key === beginsOn.toString())
          .map(([, reason]) => ['eva', reason]),
      ),
    beginsOn: BEGINS_ON,
    people: [given.person ?? person()],
    rounds: run === null ? [] : [run],
    today: date(today),
  })[0]
}

function assertState(actual: ReturnType<typeof entryOf>, expected: ActivityState): void {
  assert.deepEqual(actual?.state, expected)
}

describe('how somebody stands in the round', () => {
  it('waits with the last e-mail confirmed and the first day outside the newsroom', () => {
    let entry = entryOf('2027-09-20')
    assertState(entry, {
      dropsFrom: date('2027-11-24'),
      kind: 'waiting',
      last: { on: date('2027-09-01'), step: 'question' },
    })
    assert.equal(entry?.roundId, 'round')
    assert.equal(isWarned(entry!.state), false)
  })

  it('counts the drop from the warning when it left late, and knows it did', () => {
    let warned = round({
      notices: [notice('question', '2027-09-01'), notice('final-warning', '2027-11-20')],
    })
    let entry = entryOf('2027-11-24', { round: warned })
    assertState(entry, {
      dropsFrom: date('2027-11-27'),
      kind: 'waiting',
      last: { on: date('2027-11-20'), step: 'final-warning' },
    })
    assert.equal(isWarned(entry!.state), true)
  })

  it('says since when an e-mail is tried in vain, until one address confirms it', () => {
    let reminders = [notice('question', '2027-09-01'), notice('first-reminder', '2027-09-29', null)]
    assertState(entryOf('2027-10-02', { round: round({ notices: reminders }) }), {
      kind: 'unconfirmed',
      step: 'first-reminder',
      triedSince: date('2027-09-29'),
    })
    let second = { ...notice('first-reminder', '2027-09-29'), email: 'adamova@external.test' }
    let entry = entryOf('2027-10-02', {
      person: person({ emails: [EMAIL, second.email] }),
      round: round({ notices: [...reminders, second] }),
    })
    assert.equal(entry?.state.kind, 'waiting')
  })

  it('takes a question tried in vain at an address changed since for one still to go', () => {
    let unsent = round({ askedOn: null, notices: [notice('question', '2027-09-01', null)] })
    assert.equal(entryOf('2027-09-03', { round: unsent })?.state.kind, 'unconfirmed')
    let changed = person({ emails: ['nova@external.test'] })
    assertState(entryOf('2027-09-03', { person: changed, round: unsent }), { kind: 'to-ask' })
  })

  it('cannot ask whoever has no address, whose round an editor may still end', () => {
    let nobody = person({ emails: [] })
    let entry = entryOf('2027-10-02', { person: nobody })
    assertState(entry, { kind: 'no-address' })
    assert.equal(entry?.roundId, 'round')
    assertState(entryOf('2027-10-02', { person: nobody, round: null }), { kind: 'no-address' })
  })

  it('asks whoever has no round yet in its first month, and in the next round after it', () => {
    assertState(entryOf('2027-09-30', { round: null }), { kind: 'to-ask' })
    assertState(entryOf('2027-10-01', { round: null }), { kind: 'next-round' })
  })

  it('says why somebody is not asked, though the job has not ended their round yet', () => {
    let active = { '2027-09-01': 'contributed' } as const
    let entry = entryOf('2027-10-02', { active })
    assertState(entry, { kind: 'active', reason: 'contributed' })
    assert.equal(entry?.roundId, null)
    assertState(entryOf('2027-10-02', { active, round: null }), {
      kind: 'active',
      reason: 'contributed',
    })
    let over = round({ endedAt: at('2027-09-20'), outcome: 'active' })
    assertState(entryOf('2027-10-02', { round: over }), { kind: 'active', reason: null })
  })

  it('judges a round begun earlier by its own beginning', () => {
    let late = round({ beginsOn: date('2027-03-01') })
    let march = { '2027-03-01': 'came' } as const
    let september = { '2027-09-01': 'came' } as const
    assert.equal(entryOf('2027-09-20', { active: march, round: late })?.state.kind, 'active')
    assert.equal(entryOf('2027-09-20', { active: september, round: late })?.state.kind, 'waiting')
  })

  it('tells who goes on, who left and who came back, by where the person is now', () => {
    let confirmed = round({ endedAt: at('2027-09-20'), outcome: 'confirmed' })
    assertState(entryOf('2027-10-02', { round: confirmed }), {
      kind: 'staying',
      since: date('2027-09-20'),
    })
    let outside = person({ isInNewsroom: false, leftOn: date('2027-09-25') })
    for (let one of [round(), confirmed, round({ endedAt: at('2027-09-25'), outcome: 'left' })]) {
      let entry = entryOf('2027-10-02', { person: outside, round: one })
      assertState(entry, { kind: 'left', since: date('2027-09-25') })
      assert.equal(entry?.roundId, null)
    }
    let back = person({ cameOn: date('2027-10-01') })
    for (let outcome of ['dropped', 'left', 'returned'] as const) {
      assertState(
        entryOf('2027-10-02', {
          active: { '2027-09-01': 'came' },
          person: back,
          round: round({ endedAt: at('2027-09-25'), outcome }),
        }),
        { kind: 'returned' },
      )
    }
  })

  it('says until when a drop’s link takes the person back, from the day its notice left', () => {
    let outside = person({ isInNewsroom: false, leftOn: date('2027-11-23') })
    let dropped = (sentOn: string | null) =>
      round({
        endedAt: at('2027-11-24'),
        notices: [notice('drop', '2027-11-24', sentOn)],
        outcome: 'dropped',
      })
    assertState(entryOf('2027-11-28', { person: outside, round: dropped('2027-11-26') }), {
      isTold: true,
      kind: 'dropped',
      outsideSince: date('2027-11-24'),
      returnsUntil: date('2027-12-26'),
    })
    assertState(entryOf('2027-11-28', { person: outside, round: dropped(null) }), {
      isTold: false,
      kind: 'dropped',
      outsideSince: date('2027-11-24'),
      returnsUntil: date('2027-12-24'),
    })
  })

  it('leaves out whoever is outside the newsroom and was not asked in the round', () => {
    let outside = person({ isInNewsroom: false, leftOn: date('2027-05-01') })
    assert.equal(entryOf('2027-10-02', { person: outside, round: null }), undefined)
    let earlier = round({
      beginsOn: date('2027-03-01'),
      endedAt: at('2027-05-01'),
      outcome: 'left',
    })
    assert.equal(entryOf('2027-10-02', { person: outside, round: earlier }), undefined)
  })

  it('keeps whoever an earlier round dropped until the link stops taking them back', () => {
    let outside = person({ isInNewsroom: false, leftOn: date('2027-07-01') })
    let dropped = (sentOn: string | null) =>
      round({
        beginsOn: date('2027-03-01'),
        endedAt: at('2027-07-02'),
        notices: [notice('drop', '2027-07-02', sentOn)],
        outcome: 'dropped',
      })
    let kindOn = (today: string, sentOn: string | null, who = outside) =>
      entryOf(today, { person: who, round: dropped(sentOn) })?.state.kind
    assert.equal(kindOn('2027-09-01', '2027-08-11'), 'dropped')
    assert.equal(kindOn('2027-09-10', '2027-08-11'), 'dropped')
    assert.equal(kindOn('2027-09-11', '2027-08-11'), undefined)
    assert.equal(kindOn('2027-09-11', null), 'dropped')

    let leftLater = person({ isInNewsroom: false, leftOn: date('2027-08-01') })
    assert.equal(kindOn('2027-09-01', '2027-08-11', leftLater), undefined)
    assert.equal(kindOn('2027-09-01', '2027-08-11', person()), 'to-ask')
  })
})
