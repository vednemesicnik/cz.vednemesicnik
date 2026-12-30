import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import { formatAmountWithCurrency } from '../domain/public/money.ts'
import type { RecurrencePlan } from '../domain/recurrence.ts'
import { namedAuthor } from '../domain/person.ts'
import {
  describeEnd,
  describePlan,
  firingPlans,
  markExamples,
  planState,
  rules,
  soonestIssue,
  summariseRecurrence,
} from './recurrence-labels.ts'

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

describe('the word a plan is in', () => {
  it('says nothing at all while it is simply running', () => {
    assert.equal(planState(aPlan(), TODAY), null)
  })

  it('calls a switched-off plan paused', () => {
    let plan = aPlan({
      paused: {
        at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(),
        by: namedAuthor('Marek Vzorový'),
      },
    })

    assert.equal(planState(plan, TODAY), 'Pozastaveno')
  })

  /*
   * Ended beats paused. A plan somebody switched off and then stopped for good is over,
   * and calling it "pozastaveno" would invite an attempt to switch it back on.
   */
  it('calls an ended plan ended, even when it was paused first', () => {
    let plan = aPlan({
      ended: { at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(), by: namedAuthor('Marek Vzorový') },
      paused: {
        at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(),
        by: namedAuthor('Marek Vzorový'),
      },
    })

    assert.equal(planState(plan, TODAY), 'Ukončeno')
  })

  it('calls a plan with no dates left spent, without anything being stored', () => {
    let plan = aPlan({
      end: { count: 2, kind: 'after-count' },
      issued: 2,
      lastIssuedOn: day('2026-09-01'),
    })

    assert.equal(planState(plan, TODAY), 'Vyčerpáno')
  })
})

describe('how a plan reads in the panel', () => {
  it('gives the rhythm, the anchor and the money', () => {
    assert.equal(
      describePlan(aPlan()),
      `měsíčně od 1. 8. 2026 · ${formatAmountWithCurrency(840000)}`,
    )
  })

  it('adds the lines up rather than showing only the first', () => {
    let plan = aPlan({
      items: [
        { description: 'A', position: 1, quantity: 2, unit: 'ks', unitPrice: 100000 },
        { description: 'B', position: 2, quantity: 1, unit: 'ks', unitPrice: 50000 },
      ],
    })

    assert.equal(describePlan(plan), `měsíčně od 1. 8. 2026 · ${formatAmountWithCurrency(250000)}`)
  })

  it('names the half-yearly rhythm the design asked for', () => {
    assert.equal(
      describePlan(aPlan({ period: 'half-yearly' })),
      `pololetně od 1. 8. 2026 · ${formatAmountWithCurrency(840000)}`,
    )
  })
})

describe('how a plan ends, spelled out', () => {
  it('says so plainly when only switching it off will stop it', () => {
    assert.equal(describeEnd(aPlan(), TODAY), 'Bez konce')
  })

  it('gives the date when it ends on one, and no countdown', () => {
    let plan = aPlan({ end: { kind: 'on-date', on: day('2026-10-15') } })

    assert.equal(describeEnd(plan, TODAY), 'K datu 15. 10. 2026')
  })

  /* "zbývá 9 z 12 · poslední 1. 4. 2027" — the design's own line, both numbers off the plan. */
  it('counts down only for the counting ending', () => {
    let plan = aPlan({
      end: { count: 12, kind: 'after-count' },
      issued: 3,
      lastIssuedOn: day('2026-07-01'),
    })

    assert.equal(describeEnd(plan, TODAY), 'Po 12 fakturách · zbývá 9 · poslední 1. 4. 2027')
  })
})

describe('summing a customer up', () => {
  it('says there is nothing when there is nothing', () => {
    assert.equal(summariseRecurrence([], TODAY), 'zatím bez pravidla')
  })

  it('counts the rules and names the soonest date', () => {
    assert.equal(
      summariseRecurrence([aPlan(), aPlan({ id: 'r2', startsOn: day('2026-09-05') })], TODAY),
      '2 pravidla · nejbližší vystavení 1. 8. 2026',
    )
  })

  /* A paused plan keeps its dates on screen but is not what fires next. */
  it('ignores the plans that will not fire', () => {
    let paused = aPlan({
      paused: {
        at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(),
        by: namedAuthor('Marek Vzorový'),
      },
    })
    let ended = aPlan({
      ended: { at: TODAY.toZonedDateTime(TIME_ZONE).toInstant(), by: namedAuthor('Marek Vzorový') },
      id: 'r2',
    })

    assert.equal(soonestIssue([paused, ended], TODAY), null)
    assert.equal(summariseRecurrence([paused, ended], TODAY), '2 pravidla · nic se nechystá')
  })

  it('counts in Czech, all three ways', () => {
    assert.deepEqual([rules(1), rules(3), rules(7)], ['1 pravidlo', '3 pravidla', '7 pravidel'])
  })
})

describe('the legend under the mark buttons', () => {
  /*
   * The legend is a promise about what the marks will print, so it has to be read off the
   * rule's own first issue. Hard-coding the design's example month made it claim "srpen"
   * and "1.–31. 8. 2026" for a rule that fires in September and bills a quarter.
   */
  it('reads the marks off the date the rule actually fires on', () => {
    assert.deepEqual(markExamples(day('2026-09-05'), 'quarterly'), [
      { description: 'září · měsíc vystavení, v 1. pádu', name: 'mesic' },
      { description: '2026', name: 'rok' },
      { description: '3. čtvrtletí', name: 'ctvrtleti' },
      { description: '5. 9. – 4. 12. 2026 · celý fakturovaný interval', name: 'obdobi' },
    ])
  })

  it('lets the period decide how long {obdobi} runs', () => {
    let monthly = markExamples(day('2026-08-01'), 'monthly')
    let yearly = markExamples(day('2026-08-01'), 'yearly')

    assert.equal(monthly[3]?.description, '1.–31. 8. 2026 · celý fakturovaný interval')
    assert.equal(yearly[3]?.description, '1. 8. 2026 – 31. 7. 2027 · celý fakturovaný interval')
  })

  /* Before the period and the first issue are answered there is no date to demonstrate on,
     and inventing one would be inventing the schedule. */
  it('describes the marks rather than demonstrating them with no schedule', () => {
    assert.deepEqual(markExamples(null, null), [
      { description: 'měsíc vystavení, v 1. pádu', name: 'mesic' },
      { description: 'rok vystavení', name: 'rok' },
      { description: 'čtvrtletí vystavení', name: 'ctvrtleti' },
      { description: 'celý fakturovaný interval', name: 'obdobi' },
    ])
  })

  it('says nothing concrete when only half the schedule is known', () => {
    assert.equal(
      markExamples(day('2026-08-01'), null)[0]?.description,
      'měsíc vystavení, v 1. pádu',
    )
    assert.equal(markExamples(null, 'monthly')[0]?.description, 'měsíc vystavení, v 1. pádu')
  })

  it("keeps the closed vocabulary of four, in the design's order", () => {
    assert.deepEqual(
      markExamples(null, null).map((mark) => mark.name),
      ['mesic', 'rok', 'ctvrtleti', 'obdobi'],
    )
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
