import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import type { RecurrencePlan } from './recurrence.ts'
import {
  dueIssueDate,
  expandRecurringDescription,
  finalIssueOn,
  nextIssueOn,
  planTotal,
  type RecurrencePeriod,
  recurringItems,
  remainingDates,
  remainingIssues,
  upcomingIssueDates,
} from './recurrence.ts'
import { namedAuthor } from './person.ts'

/** A description on the invoice of a plan that started on that day. */
function expanded(description: string, on: Temporal.PlainDate, period: RecurrencePeriod): string {
  return expandRecurringDescription(description, on, { period, startsOn: on })
}

const REFERENCE = Temporal.PlainDate.from('2026-07-28')

function day(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value)
}

/** The design's own example: monthly, on the 1st, one line carrying `{mesic}`. */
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
        unitPrice: 450000,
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

function asStrings(dates: Temporal.PlainDate[]): string[] {
  return dates.map((date) => date.toString())
}

describe('when the plan fires', () => {
  /* The design's preview, literally: "Nejbližší vystavení: 1. 8. 2026 · 1. 9. · 1. 10." */
  it('walks a monthly plan forward a month at a time', () => {
    assert.deepEqual(asStrings(upcomingIssueDates(aPlan(), REFERENCE, 3)), [
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
    ])
  })

  it('walks a quarterly plan three months at a time from where it starts', () => {
    let plan = aPlan({ period: 'quarterly', startsOn: day('2026-08-15') })

    assert.deepEqual(asStrings(upcomingIssueDates(plan, REFERENCE, 3)), [
      '2026-08-15',
      '2026-11-15',
      '2027-02-15',
    ])
  })

  /* The school year the design's sample customer invoices by: two terms, not four. */
  it('walks a half-yearly plan six months at a time', () => {
    let plan = aPlan({ period: 'half-yearly', startsOn: day('2026-09-01') })

    assert.deepEqual(asStrings(upcomingIssueDates(plan, REFERENCE, 3)), [
      '2026-09-01',
      '2027-03-01',
      '2027-09-01',
    ])
  })

  it('walks a yearly plan a year at a time', () => {
    let plan = aPlan({ period: 'yearly' })

    assert.deepEqual(asStrings(upcomingIssueDates(plan, REFERENCE, 2)), [
      '2026-08-01',
      '2027-08-01',
    ])
  })

  /*
   * "Den vystavení" is a promise about happening once a month, not about the number
   * printed on the calendar. A plan on the 31st that skipped February would be the kind
   * of gap nobody notices until the accounts are being closed.
   */
  it('moves the 31st to the last day of a shorter month, and back again', () => {
    let plan = aPlan({ startsOn: day('2027-01-31') })

    assert.deepEqual(asStrings(upcomingIssueDates(plan, day('2027-01-01'), 4)), [
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ])
  })

  it('does not offer a date the plan has already been run for', () => {
    let plan = aPlan({ issued: 1, lastIssuedOn: day('2026-08-01') })

    assert.equal(nextIssueOn(plan, day('2026-08-01'))?.toString(), '2026-09-01')
  })

  it('keeps showing the dates of a paused plan, because it is not over', () => {
    let plan = aPlan({
      paused: {
        at: REFERENCE.toZonedDateTime(TIME_ZONE).toInstant(),
        by: namedAuthor('Eva Vzorová'),
      },
    })

    assert.equal(nextIssueOn(plan, REFERENCE)?.toString(), '2026-08-01')
  })
})

describe('the three ways a plan ends', () => {
  it('runs until it is switched off, with no last date to show', () => {
    let plan = aPlan()

    assert.equal(remainingIssues(plan), null)
    assert.equal(finalIssueOn(plan, REFERENCE), null)
  })

  /* "zbývá 9 z 12 · poslední 1. 4. 2027" — both numbers off the same plan. */
  it('counts down the remaining invoices and knows which one is last', () => {
    let plan = aPlan({
      end: { count: 12, kind: 'after-count' },
      issued: 3,
      lastIssuedOn: day('2026-07-01'),
    })

    assert.equal(remainingIssues(plan), 9)
    assert.equal(finalIssueOn(plan, REFERENCE)?.toString(), '2027-04-01')
  })

  it('gives up on a count no plan could reach, rather than list its every date', () => {
    let plan = aPlan({ end: { count: 1_000_000_000, kind: 'after-count' } })

    assert.ok((finalIssueOn(plan, REFERENCE)?.year ?? 0) < 2200)
  })

  it('offers the date it still owes first, and counts it among those left', () => {
    let plan = aPlan({
      end: { count: 2, kind: 'after-count' },
      issued: 1,
      lastIssuedOn: day('2026-08-01'),
      owesFrom: day('2026-07-28'),
    })

    assert.deepEqual(asStrings(upcomingIssueDates(plan, day('2026-09-03'), 3)), ['2026-09-01'])
    assert.equal(remainingDates(plan, day('2026-09-03')), 1)
    assert.equal(finalIssueOn(plan, day('2026-09-03'))?.toString(), '2026-09-01')
  })

  it('stops offering dates once the count is spent', () => {
    let plan = aPlan({
      end: { count: 2, kind: 'after-count' },
      issued: 2,
      lastIssuedOn: day('2026-09-01'),
    })

    assert.deepEqual(upcomingIssueDates(plan, REFERENCE, 3), [])
    assert.equal(dueIssueDate(plan, day('2026-10-01')), null)
  })

  it('offers no more dates than the count has left', () => {
    let plan = aPlan({ end: { count: 12, kind: 'after-count' }, issued: 10 })

    assert.equal(upcomingIssueDates(plan, REFERENCE, 5).length, 2)
  })

  it('ends on the last scheduled day at or before the end date', () => {
    let plan = aPlan({ end: { kind: 'on-date', on: day('2026-10-15') } })

    assert.equal(finalIssueOn(plan, REFERENCE)?.toString(), '2026-10-01')
    assert.deepEqual(asStrings(upcomingIssueDates(plan, REFERENCE, 5)), [
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
    ])
  })

  it('writes nothing after the end date has passed', () => {
    let plan = aPlan({
      end: { kind: 'on-date', on: day('2026-09-30') },
      issued: 2,
      lastIssuedOn: day('2026-09-01'),
    })

    assert.equal(dueIssueDate(plan, day('2026-10-01')), null)
  })
})

describe('what the scheduler owes on a given day', () => {
  it('owes the invoice on the day itself', () => {
    assert.equal(dueIssueDate(aPlan(), day('2026-08-01'))?.toString(), '2026-08-01')
  })

  it('owes nothing the day before', () => {
    assert.equal(dueIssueDate(aPlan(), day('2026-07-31')), null)
  })

  /* A tick that ran late still dates the invoice the day the plan promised. */
  it('dates a late invoice the day it was due, not the day the tick ran', () => {
    assert.equal(dueIssueDate(aPlan(), day('2026-08-04'))?.toString(), '2026-08-01')
  })

  it('owes nothing on a second tick the same day', () => {
    let plan = aPlan({ issued: 1, lastIssuedOn: day('2026-08-01') })

    assert.equal(dueIssueDate(plan, day('2026-08-01')), null)
  })

  /*
   * The point of a pause: it is a decision not to invoice, so the months it covers are
   * gone rather than owed. Resuming in July after switching off in April must not post
   * three back-dated invoices for months the association deliberately sent nothing in.
   */
  it('owes nothing at all while it is paused', () => {
    let plan = aPlan({
      paused: {
        at: REFERENCE.toZonedDateTime(TIME_ZONE).toInstant(),
        by: namedAuthor('Eva Vzorová'),
      },
    })

    assert.equal(dueIssueDate(plan, day('2026-08-01')), null)
  })

  it('owes one invoice after a pause, not the months it slept through', () => {
    let plan = aPlan({ issued: 1, lastIssuedOn: day('2026-08-01') })

    assert.equal(dueIssueDate(plan, day('2026-11-05'))?.toString(), '2026-11-01')
  })
})

describe('the lines the plan writes', () => {
  /* The design's four marks, and only those four. */
  it('fills {mesic} in from the issue date, in the nominative and without the year', () => {
    assert.equal(
      expanded('Vedení kroužku — {mesic}', day('2026-08-01'), 'monthly'),
      'Vedení kroužku — srpen',
    )
  })

  it('gives the year its own mark, so a description can use either or both', () => {
    assert.equal(
      expanded('Vedení kroužku — {mesic} {rok}', day('2026-08-01'), 'monthly'),
      'Vedení kroužku — srpen 2026',
    )
    assert.equal(
      expanded('Předplatné na rok {rok}', day('2026-08-01'), 'yearly'),
      'Předplatné na rok 2026',
    )
  })

  it('names the calendar quarter the invoice falls in', () => {
    assert.equal(
      expanded('Nájem — {ctvrtleti}', day('2026-08-01'), 'quarterly'),
      'Nájem — 3. čtvrtletí',
    )
  })

  /* "1.–31. 8. 2026" — what the design prints, repeated parts collapsed. */
  it('spells out the interval the invoice covers, which depends on the period', () => {
    assert.equal(
      expanded('Nájem za {obdobi}', day('2026-08-01'), 'monthly'),
      'Nájem za 1.–31. 8. 2026',
    )
    assert.equal(
      expanded('Nájem za {obdobi}', day('2026-08-01'), 'quarterly'),
      'Nájem za 1. 8. – 31. 10. 2026',
    )
  })

  it('carries the interval over the turn of the year', () => {
    assert.equal(
      expanded('Nájem za {obdobi}', day('2026-12-01'), 'quarterly'),
      'Nájem za 1. 12. 2026 – 28. 2. 2027',
    )
  })

  it('leaves no day out where a plan of the 31st meets a shorter month', () => {
    let rhythm = { period: 'monthly', startsOn: day('2027-01-31') } as const
    let period = (on: string) => expandRecurringDescription('{obdobi}', day(on), rhythm)

    assert.equal(period('2027-02-28'), '28. 2. – 30. 3. 2027')
    assert.equal(period('2027-03-31'), '31. 3. – 29. 4. 2027')
  })

  it('leaves a mark it does not know alone', () => {
    assert.equal(expanded('Faktura {neznamy}', day('2026-08-01'), 'monthly'), 'Faktura {neznamy}')
  })

  it('takes the price from the plan and computes the line total at issue', () => {
    let items = recurringItems(
      aPlan({
        items: [
          aPlan().items[0]!,
          { ...aPlan().items[0]!, position: 2, quantity: 2, unitPrice: 30000 },
        ],
      }),
      day('2026-09-01'),
    )

    assert.deepEqual(
      items.map((item) => item.description),
      ['Vedení kroužku školních médií — září 2026', 'Vedení kroužku školních médií — září 2026'],
    )
    assert.deepEqual(
      items.map((item) => item.total),
      [450000, 60000],
    )
    assert.deepEqual(
      items.map((item) => item.position),
      [1, 2],
    )
  })
})

describe('planTotal', () => {
  it('rounds the sum as the invoices of the customer are', () => {
    let items = [{ ...aPlan().items[0]!, quantity: 1, unitPrice: 10_047 }]

    assert.equal(planTotal({ items }, 'none'), 10_047)
    assert.equal(planTotal({ items }, 'tenths'), 10_050)
    assert.equal(planTotal({ items }, 'crowns'), 10_000)
  })
})
