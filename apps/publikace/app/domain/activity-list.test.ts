import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { listedEntries, viewActivity, warnedPeople } from './activity-list.ts'
import type { ActivityState, OverviewEntry } from './activity-overview.ts'

const date = (value: string) => Temporal.PlainDate.from(value)

function entry(name: string, state: ActivityState, roundId: string | null = name): OverviewEntry {
  return {
    begunOn: roundId === null ? null : date('2027-09-01'),
    person: {
      cameOn: null,
      changedAt: Temporal.Instant.from('2027-01-01T00:00:00Z'),
      changedBy: null,
      emails: [],
      id: name,
      isInNewsroom: true,
      joinedOn: null,
      leftOn: null,
      name,
      roles: [],
    },
    roundId,
    state,
  }
}

function waiting(
  drop: string,
  step: 'final-warning' | 'first-reminder' = 'first-reminder',
): ActivityState {
  return { dropsFrom: date(drop), kind: 'waiting', last: { on: date('2027-10-01'), step } }
}

const namesOf = (entries: readonly OverviewEntry[]) => entries.map(({ person }) => person.name)

describe('listedEntries', () => {
  it('puts whoever has the least time first and those without a day last', () => {
    let entries = [
      entry('Adam Bartoš', { kind: 'to-ask' }),
      entry('Jan Říha', waiting('2027-12-13')),
      entry('Klára Dvořáková', waiting('2027-11-24', 'final-warning')),
      entry('Eva Adamová', waiting('2027-11-24', 'final-warning')),
    ]
    assert.deepEqual(namesOf(listedEntries(entries, 'waiting')), [
      'Eva Adamová',
      'Klára Dvořáková',
      'Jan Říha',
      'Adam Bartoš',
    ])
  })

  it('puts a round that reaches nobody before a missing address without one', () => {
    let entries = [
      entry('Eva Adamová', { kind: 'no-address' }, null),
      entry('Tereza Malá', {
        kind: 'unconfirmed',
        step: 'question',
        triedSince: date('2027-09-01'),
      }),
    ]
    assert.deepEqual(namesOf(listedEntries(entries, 'unreachable')), ['Tereza Malá', 'Eva Adamová'])
  })

  it('puts the last to leave first and an unknown day last', () => {
    let entries = [
      entry('Eva Adamová', { kind: 'left', since: null }),
      entry('Jan Říha', { kind: 'left', since: date('2027-10-01') }),
      entry('Tereza Malá', {
        isTold: true,
        kind: 'dropped',
        outsideSince: date('2027-11-24'),
        returnsUntil: date('2027-12-24'),
      }),
    ]
    assert.deepEqual(namesOf(listedEntries(entries, 'outside')), [
      'Tereza Malá',
      'Jan Říha',
      'Eva Adamová',
    ])
  })
})

describe('viewActivity', () => {
  let many = (count: number, state: ActivityState) =>
    Array.from({ length: count }, (_, index) =>
      entry(`Osoba ${String(index).padStart(2, '0')}`, state),
    )

  it('pages the filters that only report, and shows the queues whole', () => {
    let active = many(45, { kind: 'active', reason: 'came' })
    let list = viewActivity(active, { filter: 'not-asked', page: 9 })
    assert.equal(list.page, 3)
    assert.equal(list.pages, 3)
    assert.equal(list.shown.length, 5)

    let queue = viewActivity(many(45, waiting('2027-12-13')), { filter: 'waiting', page: 2 })
    assert.equal(queue.page, 1)
    assert.equal(queue.pages, 1)
    assert.equal(queue.shown.length, 45)
  })

  it('counts every filter, and marks those that wait on an editor', () => {
    let calm = viewActivity(
      [entry('Jan Říha', waiting('2027-12-13')), entry('Eva Malá', { kind: 'no-address' }, null)],
      { filter: 'staying', page: 1 },
    )
    assert.deepEqual(calm.counts, {
      'not-asked': 0,
      outside: 0,
      staying: 0,
      unreachable: 1,
      waiting: 1,
    })
    assert.deepEqual(calm.urgent, [])

    let urgent = viewActivity(
      [
        entry('Jan Říha', waiting('2027-11-24', 'final-warning')),
        entry('Eva Malá', { kind: 'no-address' }),
      ],
      { filter: 'waiting', page: 1 },
    )
    assert.deepEqual(urgent.urgent, ['waiting', 'unreachable'])
  })
})

describe('warnedPeople', () => {
  it('are those whom the final warning reached, the first one due first', () => {
    let entries = [
      entry('Eva Adamová', waiting('2027-11-26', 'final-warning')),
      entry('Jan Říha', waiting('2027-11-24', 'final-warning')),
      entry('Klára Dvořáková', waiting('2027-11-20')),
    ]
    assert.deepEqual(warnedPeople(entries), [
      { dropsFrom: date('2027-11-24'), name: 'Jan Říha' },
      { dropsFrom: date('2027-11-26'), name: 'Eva Adamová' },
    ])
  })
})
