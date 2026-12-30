import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import type { RecurrencePlan } from '../domain/recurrence.ts'
import { namedAuthor } from '../domain/person.ts'
import { firingPlans, rules, soonestIssue } from './recurrence-labels.ts'

const TODAY = Temporal.PlainDate.from('2026-07-28')

function day(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value)
}

function aPlan(overrides: Partial<RecurrencePlan> = {}): RecurrencePlan {
  return {
    created: null,
    customerId: 'c6',
    end: { kind: 'when-switched-off' },
    ended: null,
    id: 'r1',
    issued: 0,
    items: [
      {
        description: 'Vedení kroužku školních médií — {mesic} {rok}',
        position: 1,
        quantity: 1,
        unit: 'ks',
        unitPrice: 840000,
      },
    ],
    lastIssuedOn: null,
    name: 'Vedení kroužku školních médií',
    orderNumber: '',
    outcome: 'issued',
    owesFrom: null,
    paused: null,
    period: 'monthly',
    startsOn: day('2026-08-01'),
    updated: null,
    waitingSince: null,
    ...overrides,
  }
}

describe('rules', () => {
  it('counts in Czech, all three ways', () => {
    assert.deepEqual([rules(1), rules(3), rules(7)], ['1 pravidlo', '3 pravidla', '7 pravidel'])
  })
})

describe('soonestIssue', () => {
  it('is the nearest day among the rules, with the rule it belongs to', () => {
    let later = aPlan({ id: 'r2', startsOn: day('2026-09-05') })
    let soonest = soonestIssue([later, aPlan()], TODAY)

    assert.equal(soonest?.plan.id, 'r1')
    assert.deepEqual(soonest?.on, day('2026-08-01'))
  })
})

describe('which rules an edit will actually reach', () => {
  it('counts a running rule', () => {
    assert.equal(firingPlans([aPlan()], TODAY).length, 1)
  })

  /* All three write nothing, and a warning about what an edit reaches must not count them. */
  it('leaves out the paused, the ended and the spent', () => {
    let paused = aPlan({
      id: 'r2',
      paused: {
        at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(),
        by: namedAuthor('Marek Vzorový'),
      },
    })
    let ended = aPlan({
      ended: { at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(), by: namedAuthor('Marek Vzorový') },
      id: 'r3',
    })
    let spent = aPlan({
      end: { count: 2, kind: 'after-count' },
      id: 'r4',
      issued: 2,
      lastIssuedOn: day('2026-09-01'),
    })

    assert.deepEqual(firingPlans([paused, ended, spent], TODAY), [])
  })

  it('agrees with the soonest date it feeds', () => {
    let paused = aPlan({
      id: 'r2',
      paused: {
        at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(),
        by: namedAuthor('Marek Vzorový'),
      },
    })

    assert.equal(firingPlans([paused], TODAY).length, 0)
    assert.equal(soonestIssue([paused], TODAY), null)
  })
})
