import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  atCustomers,
  customers,
  customersFound,
  invoicesFound,
  days,
  invoices,
  invoicesMarkedPaid,
  invoicesSkipped,
  records,
  recurrencePlansGenitive,
  recurrencePlansIssuing,
  reminders,
  remindersSent,
} from './plurals.ts'

/*
 * Czech has three forms — one, two-to-four, and the rest — and **zero takes the last**,
 * which is the trap a bare `count < 5` falls into.
 */
describe('counted nouns', () => {
  it('declines through all three forms', () => {
    assert.deepEqual([1, 3, 8].map(invoices), ['1 faktura', '3 faktury', '8 faktur'])
    assert.deepEqual([1, 3, 8].map(days), ['1 den', '3 dny', '8 dní'])
    assert.deepEqual([1, 2, 5].map(reminders), ['1 upomínka', '2 upomínky', '5 upomínek'])
    assert.deepEqual([1, 3, 8].map(records), ['1 záznam', '3 záznamy', '8 záznamů'])
  })

  it('gives zero the many form, not the small one', () => {
    assert.equal(invoices(0), '0 faktur')
    assert.equal(reminders(0), '0 upomínek')
  })
})

/*
 * The clause, not just the noun. "3 faktury označeno" is the mistake that comes from
 * gluing a verb onto a correctly declined noun and calling it done.
 */
/* The verb agrees with the count too, and from five up the noun goes to the genitive plural
   and takes the singular verb back — the trap a noun-only helper walks into. */
describe('the sentence about rules that issue', () => {
  it('declines the noun and the verb together', () => {
    assert.deepEqual([1, 2, 4, 5, 0].map(recurrencePlansIssuing), [
      '1 pravidlo opakování vystavuje',
      '2 pravidla opakování vystavují',
      '4 pravidla opakování vystavují',
      '5 pravidel opakování vystavuje',
      '0 pravidel opakování vystavuje',
    ])
  })

  it('puts the rules into the genitive after z', () => {
    assert.deepEqual([1, 2, 5].map(recurrencePlansGenitive), [
      '1 pravidla opakování',
      '2 pravidel opakování',
      '5 pravidel opakování',
    ])
  })
})

describe('the bulk payment sentence', () => {
  it('agrees the participle with the count, not only the noun', () => {
    assert.equal(invoicesMarkedPaid(1), '1 faktura označena jako zaplacená')
    assert.equal(invoicesMarkedPaid(3), '3 faktury označeny jako zaplacené')
    assert.equal(invoicesMarkedPaid(6), '6 faktur označeno jako zaplacené')
  })

  it('agrees the skipped tail the same way', () => {
    assert.deepEqual([1, 2, 5].map(invoicesSkipped), [
      '1 přeskočena',
      '2 přeskočeny',
      '5 přeskočeno',
    ])
  })
})

describe('the customers in a sentence', () => {
  it('are counted in the nominative and after u', () => {
    assert.deepEqual([0, 1, 3, 5].map(customers), [
      '0 odběratelů',
      '1 odběratel',
      '3 odběratelé',
      '5 odběratelů',
    ])
    assert.deepEqual([1, 2].map(atCustomers), ['u 1 odběratele', 'u 2 odběratelů'])
  })
})

describe('a sentence with a count', () => {
  it('agrees its verb', () => {
    assert.deepEqual([1, 2, 5].map(remindersSent), [
      'odešla 1 upomínka',
      'odešly 2 upomínky',
      'odešlo 5 upomínek',
    ])
    assert.deepEqual([1, 3, 5].map(customersFound), [
      'se našel 1 odběratel',
      'se našli 3 odběratelé',
      'se našlo 5 odběratelů',
    ])
    assert.deepEqual([1, 3, 5].map(invoicesFound), [
      'se našla 1 faktura',
      'se našly 3 faktury',
      'se našlo 5 faktur',
    ])
  })
})
