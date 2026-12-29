import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { invoiceState } from '../domain/invoice.ts'
import { createSeedState } from './fixtures.server.ts'
import { issued, REFERENCE } from './test-data.server.ts'
import { createTestRepository } from './test-repository.server.ts'

describe('the seeded data', () => {
  it('keeps the gap left by a removed invoice', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let invoices = await repository.listInvoices(2026)
    let numbers = invoices.map((invoice) => invoice.number)

    assert.ok(!numbers.includes('20260005'), 'the fixture models a removed invoice')

    // And the next number must step over the gap, not fill it.
    let next = await issued(repository)
    assert.equal(next.invoice.number, '20260014')
  })

  it('lists invoices newest first, with drafts on top', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let invoices = await repository.listInvoices(2026)

    assert.ok(invoices.length > 0)
    assert.ok(invoices.every((invoice) => invoice.issueDate.year === 2026))
    assert.equal(invoices[0]?.number, null, 'the draft sorts above the numbered invoices')

    let numbered = invoices.flatMap((invoice) => (invoice.number === null ? [] : [invoice.number]))
    assert.deepEqual(numbered, numbered.toSorted().toReversed())
  })

  it('offers every year that has invoices, newest first', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let years = await repository.listYears()

    assert.ok(years.includes(2025))
    assert.ok(years.includes(2026))
    assert.deepEqual(years, years.toSorted().toReversed())
  })

  /* States, not statuses: what the list has to render is the tag, and "paid" is
   now one the seed has to produce through payments rather than by declaring it. */
  it('covers every visual state the list has to render', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let invoices = [
      ...(await repository.listInvoices(2025)),
      ...(await repository.listInvoices(2026)),
    ]
    let states = new Set(invoices.map((invoice) => invoiceState(invoice, REFERENCE)))

    assert.deepEqual(
      states,
      new Set(['cancelled', 'draft', 'issued', 'overdue', 'paid', 'sent', 'undelivered']),
    )
  })

  it('includes at least one overdue invoice, with a reminder against it', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let invoices = await repository.listInvoices(2026)

    let overdue = invoices.filter(
      (invoice) =>
        (invoice.status === 'sent' || invoice.status === 'issued') &&
        Temporal.PlainDate.compare(invoice.dueDate, REFERENCE) < 0,
    )

    assert.ok(overdue.length > 0)
    assert.ok(overdue.some((invoice) => invoice.reminders > 0))
  })

  it('includes a customer that has never been invoiced and one missing its address', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let summaries = await repository.listCustomerSummaries(2026, REFERENCE)

    assert.ok(summaries.some((summary) => summary.lastInvoiceOn === null))
    assert.ok(summaries.some((summary) => summary.customer.street === ''))
  })

  it('lists customers in name order for the picker', async () => {
    let repository = await createTestRepository(createSeedState(REFERENCE))
    let names = (await repository.listCustomers()).map((customer) => customer.name)

    assert.equal(new Set(names).size, names.length)
    assert.deepEqual(
      names,
      [...names].sort((left, right) => left.localeCompare(right, 'cs')),
    )
  })
})
