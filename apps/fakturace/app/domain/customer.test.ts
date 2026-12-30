import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Customer } from './customer.ts'
import {
  averageDaysToPay,
  hasIco,
  isReadyToInvoice,
  missingBillingDetails,
  summariseCustomer,
} from './customer.ts'
import { createSeedSettings } from '../data/fixtures.server.ts'
import type { Invoice, InvoiceDraft } from './invoice.ts'
import { previewInvoice, toIssuingParty } from './invoice.ts'

const REFERENCE = Temporal.PlainDate.from('2026-07-28')

/** The whole invoice arriving `days` after it was issued. */
function paidAfter(days: number) {
  return [
    {
      actKey: null,
      amount: 100000,
      confirmed: true,
      id: 'p1',
      method: 'bank' as const,
      note: '',
      on: REFERENCE.add({ days }),
    },
  ]
}

/** The seed settings, frozen — no test here cares which values, only that they stick. */
const ISSUER = toIssuingParty(createSeedSettings(), null)

function aCustomer(overrides: Partial<Customer> = {}): Customer {
  return {
    archived: false,
    ccEmail: '',
    contactName: '',
    created: null,
    delivery: 'email' as const,
    city: 'Praha 1',
    dueDays: null,
    email: 'ucetni@external.test',
    founder: '',
    identificationNumber: '12345678',
    id: 'c1',
    name: 'Příkladná s. r. o.',
    note: '',
    payment: 'bank' as const,
    phone: '',
    rounding: 'none' as const,
    street: 'Příkladná 5',
    taxNumber: '',
    updated: null,
    zip: '000 09',
    ...overrides,
  }
}

function anInvoice(overrides: Partial<Invoice>, draft: Partial<InvoiceDraft> = {}): Invoice {
  let base = previewInvoice(
    {
      customer: {
        city: '',
        identificationNumber: '',
        name: 'Příkladná s. r. o.',
        street: '',
        taxNumber: '',
        zip: '',
      },
      customerId: 'c1',
      deliveryEmail: '',
      dueDate: REFERENCE.add({ days: 14 }),
      issueDate: REFERENCE,
      items: [
        {
          description: 'Práce',
          position: 1,
          quantity: 1,
          total: 100000,
          unit: 'ks',
          unitPrice: 100000,
        },
      ],
      note: '',
      orderNumber: '',
      delivery: 'email' as const,
      payment: 'bank' as const,
      rounding: 'none' as const,
      ...draft,
    },
    'Editor',
    ISSUER,
    '20260001',
  )

  return { ...base, ...overrides }
}

describe('missingBillingDetails', () => {
  it('accepts a private individual with no IČO', () => {
    assert.deepEqual(missingBillingDetails(aCustomer({ identificationNumber: '' })), [])
    assert.ok(isReadyToInvoice(aCustomer({ identificationNumber: '' })))
  })

  /* A half-filled record is legitimate — the list tags it rather than refusing it —
     but it cannot have an invoice issued against it. */
  it('names what is missing from a half-filled record', () => {
    let missing = missingBillingDetails(aCustomer({ city: '', street: '', zip: '' }))

    assert.deepEqual(missing, ['ulice', 'obec', 'PSČ'])
    assert.ok(!isReadyToInvoice(aCustomer({ street: '' })))
  })
})

describe('hasIco', () => {
  /* The whole point of the name. A podnikající fyzická osoba carries an IČO, so a true
     here spans companies and sole traders alike and says nothing about legal form —
     which is why the list's filter is named after the field (`Odběratel` 4a). */
  it('is true for a sole trader, who is a private individual with an IČO', () => {
    assert.ok(hasIco(aCustomer({ identificationNumber: '87654321', name: 'Jana Vzorová' })))
  })

  it('is false only when the field is empty', () => {
    assert.ok(!hasIco(aCustomer({ identificationNumber: '' })))
    assert.ok(hasIco(aCustomer({ identificationNumber: '45454541' })))
  })
})

describe('summariseCustomer', () => {
  it('leaves the year total null when nothing was ever invoiced', () => {
    let summary = summariseCustomer(aCustomer(), [], 2026, REFERENCE)

    assert.equal(summary.invoicedThisYear, null, 'a dash, not a zero')
    assert.equal(summary.lastInvoiceOn, null)
    assert.equal(summary.outstanding, 0)
  })

  /* Zero is reserved for "an invoice existed and was cancelled" — a different fact
     from "never invoiced", and the list draws them differently. */
  it('reports zero when the only invoice was cancelled', () => {
    let summary = summariseCustomer(
      aCustomer(),
      [anInvoice({ cancelledOn: REFERENCE, status: 'cancelled' })],
      2026,
      REFERENCE,
    )

    assert.equal(summary.invoicedThisYear, 0)
    assert.equal(summary.invoiceCountThisYear, 0)
    assert.equal(summary.lastInvoiceCancelled, true)
    assert.equal(summary.outstanding, 0)
  })

  it('ignores drafts entirely', () => {
    let summary = summariseCustomer(
      aCustomer(),
      [anInvoice({ number: null, status: 'draft' })],
      2026,
      REFERENCE,
    )

    assert.equal(summary.invoicedThisYear, null)
  })

  it('counts what is owed and how late the oldest of it is', () => {
    let overdue = anInvoice(
      { reminders: 2, sentOn: REFERENCE.subtract({ days: 40 }), status: 'sent' },
      { dueDate: REFERENCE.subtract({ days: 12 }), issueDate: REFERENCE.subtract({ days: 40 }) },
    )
    let recent = anInvoice({ status: 'issued' })

    let summary = summariseCustomer(aCustomer(), [overdue, recent], 2026, REFERENCE)

    assert.equal(summary.outstanding, 200000)
    assert.equal(summary.overdue?.amount, 100000, 'what is not due yet is not late')
    assert.equal(summary.overdue?.days, 12)
    assert.equal(summary.overdue?.invoiceCount, 1)
    assert.equal(summary.overdue?.toRemind?.reminders, 2)
  })

  it('has nothing overdue while every unpaid invoice is within its term', () => {
    let summary = summariseCustomer(aCustomer(), [anInvoice({ status: 'sent' })], 2026, REFERENCE)

    assert.equal(summary.overdue, null)
  })

  it('offers no reminder for an invoice paid in part, whose reminder would ask for all of it', () => {
    let part = anInvoice(
      {
        number: '20260003',
        payments: paidAfter(1).map((payment) => ({ ...payment, amount: 40000 })),
        status: 'sent',
      },
      { dueDate: REFERENCE.subtract({ days: 5 }) },
    )
    let { overdue } = summariseCustomer(aCustomer(), [part], 2026, REFERENCE)

    assert.equal(overdue?.amount, 60000)
    assert.equal(overdue?.toRemind, null)
  })

  it('offers the reminder of the longest late invoice whose state asks for one', () => {
    let dueDate = REFERENCE.subtract({ days: 30 })
    let undelivered = anInvoice(
      {
        number: '20260001',
        status: 'sent',
        undelivered: {
          at: Temporal.Instant.from('2026-07-01T08:00:00Z'),
          reason: 'adresa neexistuje',
        },
      },
      { dueDate },
    )
    let late = anInvoice(
      { number: '20260002', status: 'sent' },
      { dueDate: REFERENCE.subtract({ days: 12 }) },
    )

    let summary = summariseCustomer(aCustomer(), [late, undelivered], 2026, REFERENCE)

    assert.equal(summary.overdue?.days, 30)
    assert.equal(summary.overdue?.invoiceCount, 2)
    assert.equal(summary.overdue?.toRemind?.number, '20260002')
  })

  /* A decrease is stored below zero and owes nothing: it lowers what was invoiced this year and
     leaves what is outstanding to the invoice it corrects. */
  it('owes nothing on a corrective document, and nets it out of the year', () => {
    let invoice = anInvoice({ status: 'issued' })
    let decrease = anInvoice({
      number: 'ODD20260001',
      series: 'correction',
      status: 'issued',
      total: -30000,
    })

    let summary = summariseCustomer(aCustomer(), [invoice, decrease], 2026, REFERENCE)

    assert.equal(summary.outstanding, 100000)
    assert.equal(summary.invoicedThisYear, 70000)
    assert.equal(summary.invoiceCountThisYear, 2)
  })

  it('takes the newest issue date as the last invoice', () => {
    let older = anInvoice({ status: 'sent' }, { issueDate: REFERENCE.subtract({ days: 90 }) })
    let newer = anInvoice({ status: 'sent' }, { issueDate: REFERENCE.subtract({ days: 5 }) })

    let summary = summariseCustomer(aCustomer(), [older, newer], 2026, REFERENCE)

    assert.equal(summary.lastInvoiceOn?.toString(), newer.issueDate.toString())
    assert.equal(summary.lastInvoiceCancelled, false)
  })
})

describe('averageDaysToPay', () => {
  it('is null until something has been paid', () => {
    assert.equal(averageDaysToPay([anInvoice({ status: 'sent' })]), null)
  })

  it('averages issue-to-payment over the paid invoices only', () => {
    let quick = anInvoice({ payments: paidAfter(10), status: 'sent' })
    let slow = anInvoice({ payments: paidAfter(20), status: 'sent' })
    let unpaid = anInvoice({ status: 'sent' })

    assert.equal(averageDaysToPay([quick, slow, unpaid]), 15)
  })
})
