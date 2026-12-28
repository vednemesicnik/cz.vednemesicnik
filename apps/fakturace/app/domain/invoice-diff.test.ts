import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings } from '../data/fixtures.server.ts'
import type { Invoice, InvoiceDraft, InvoiceItem, Payment } from './invoice.ts'
import { previewInvoice, toIssuingParty } from './invoice.ts'
import { describeChanges, describePaymentChange, hasEditSinceFiled } from './invoice-diff.ts'

const REFERENCE = Temporal.PlainDate.from('2026-07-28')

/** The seed settings, frozen — no test here cares which values, only that they stick. */
const ISSUER = toIssuingParty(createSeedSettings(), null)

function item(overrides: Partial<InvoiceItem> = {}): InvoiceItem {
  return {
    description: 'Redakční práce',
    position: 1,
    quantity: 40,
    total: 1800000,
    unit: 'h',
    unitPrice: 45000,
    ...overrides,
  }
}

function aDraft(overrides: Partial<InvoiceDraft> = {}): InvoiceDraft {
  return {
    customer: {
      city: 'Praha 1',
      identificationNumber: '',
      name: 'Příkladná s. r. o.',
      street: '',
      taxNumber: '',
      zip: '',
    },
    customerId: null,
    deliveryEmail: '',
    dueDate: REFERENCE.add({ days: 14 }),
    issueDate: REFERENCE,
    items: [item()],
    note: '',
    orderNumber: '',
    delivery: 'email',
    payment: 'bank',
    rounding: 'none',
    ...overrides,
  }
}

function anInvoice(overrides: Partial<InvoiceDraft> = {}): Invoice {
  return previewInvoice(aDraft(overrides), 'Editor', ISSUER, '20260009')
}

describe('describeChanges', () => {
  /* Re-saving an untouched form is not a change, and a history full of those is a
     history nobody reads. */
  it('returns null when nothing on the document moved', () => {
    assert.equal(describeChanges(anInvoice(), aDraft()), null)
  })

  it('shows an amount as old → new', () => {
    let detail = describeChanges(anInvoice(), aDraft({ items: [item({ quantity: 44 })] }))

    assert.equal(detail, 'položka 1: 40 × 450,00 → 44 × 450,00')
  })

  it('names a moved due date with both dates', () => {
    let detail = describeChanges(anInvoice(), aDraft({ dueDate: REFERENCE.add({ days: 30 }) }))

    assert.equal(detail, 'splatnost: 11. 8. 2026 → 27. 8. 2026')
  })

  it('reports an added and a removed line', () => {
    assert.match(
      describeChanges(anInvoice(), aDraft({ items: [item(), item({ position: 2 })] })) ?? '',
      /položka 2 přidána/,
    )

    assert.match(describeChanges(anInvoice(), aDraft({ items: [] })) ?? '', /položka 1 odebrána/)
  })

  it('names the first few changes and counts the rest', () => {
    let detail = describeChanges(
      anInvoice(),
      aDraft({
        customer: {
          city: 'Brno',
          identificationNumber: '',
          name: 'Někdo jiný',
          street: '',
          taxNumber: '',
          zip: '',
        },
        dueDate: REFERENCE.add({ days: 30 }),
        issueDate: REFERENCE.subtract({ days: 1 }),
        items: [item({ quantity: 44 })],
        note: 'Nová poznámka',
        orderNumber: '',
        delivery: 'email' as const,
        payment: 'bank' as const,
        rounding: 'none' as const,
      }),
    )

    assert.match(detail ?? '', /a další 3$/)
  })

  /* The copywriter's wording, 17 Sep 2026: the field, a colon, both whole values, and
   *neuvedeno* for a side that was empty. */
  it('names the customer’s identifiers and address with both values', () => {
    let before = anInvoice()
    let customer = {
      ...before.customer,
      identificationNumber: '12345678',
      street: 'Příkladná 12',
      zip: '000 08',
    }

    assert.equal(
      describeChanges(before, aDraft({ customer })),
      'IČO odběratele: neuvedeno → 12345678, adresa odběratele: Praha 1 → Příkladná 12, 000 08 Praha 1',
    )
  })

  it('says neuvedeno for an order number that was added or removed', () => {
    assert.equal(
      describeChanges(anInvoice(), aDraft({ orderNumber: 'OBJ-2026-17' })),
      'číslo objednávky: neuvedeno → OBJ-2026-17',
    )
    assert.equal(
      describeChanges(anInvoice({ orderNumber: 'OBJ-2026-17' }), aDraft()),
      'číslo objednávky: OBJ-2026-17 → neuvedeno',
    )
  })

  it('names a line’s unit, and a line without one', () => {
    assert.equal(
      describeChanges(anInvoice(), aDraft({ items: [item({ unit: '' })] })),
      'položka 1, jednotka: h → bez jednotky',
    )
  })

  it('names the payment method and the rounding in the document’s own words', () => {
    assert.equal(
      describeChanges(anInvoice(), aDraft({ payment: 'card', rounding: 'crowns' })),
      'způsob úhrady: Převodem → Kartou, zaokrouhlení: Nezaokrouhlovat → Na celé koruny',
    )
  })

  it('reads a field an old snapshot never had as empty, not as a change', () => {
    let old = { ...anInvoice(), orderNumber: undefined } as unknown as Invoice
    assert.equal(describeChanges(old, anInvoice()), null)
  })
})

describe('hasEditSinceFiled', () => {
  it('finds nothing when the invoice prints what was filed', () => {
    let filed = anInvoice()
    assert.equal(hasEditSinceFiled({ ...filed, internalNote: 'jen pro nás' }, filed), false)
  })

  /* `07 Vystavení a historie` → **Historie**: *„Vytvořeno PDF nikdy nestojí samo — řádek důsledku bez činu je
     chyba ve verzování."* Every edit that files a version has to be one the history names. */
  it('finds nothing the history line would leave unnamed', () => {
    let filed = anInvoice()
    let edits: Partial<InvoiceDraft>[] = [
      { customer: { ...filed.customer, street: 'Nová 1' } },
      { customer: { ...filed.customer, identificationNumber: '12345678' } },
      { customer: { ...filed.customer, taxNumber: 'CZ12345678' } },
      { dueDate: REFERENCE.add({ days: 30 }) },
      { items: [item({ description: 'Jiná práce' })] },
      { items: [item({ unit: 'ks' })] },
      { items: [item({ quantity: 41, total: 1845000 })] },
      { note: 'Nová poznámka' },
      { orderNumber: 'OBJ-7' },
      { payment: 'cash' },
      { rounding: 'tenths' },
    ]

    for (let edit of edits) {
      assert.equal(hasEditSinceFiled(anInvoice(edit), filed), true, JSON.stringify(edit))
      assert.notEqual(describeChanges(filed, aDraft(edit)), null, JSON.stringify(edit))
    }
  })

  it('finds a changed order number, unit and rounding', () => {
    let filed = anInvoice()

    assert.equal(hasEditSinceFiled(anInvoice({ orderNumber: 'OBJ-7' }), filed), true)
    assert.equal(hasEditSinceFiled(anInvoice({ items: [item({ unit: 'ks' })] }), filed), true)
    assert.equal(hasEditSinceFiled(anInvoice({ rounding: 'crowns' }), filed), true)
  })

  it('finds a removed line', () => {
    let filed = anInvoice({ items: [item(), item({ position: 2 })] })
    assert.equal(hasEditSinceFiled(anInvoice(), filed), true)
  })
})

describe('describePaymentChange', () => {
  let payment: Payment = {
    actKey: null,
    amount: 4500000,
    confirmed: true,
    id: 'p1',
    method: 'bank',
    on: REFERENCE,
  }
  let unchanged = { actKey: null, amount: 4500000, method: 'bank' as const, on: REFERENCE }

  it('writes nothing when nothing moved', () => {
    assert.equal(describePaymentChange(payment, unchanged), null)
  })

  it('names a changed amount once, as a pair that leads the line', () => {
    let change = describePaymentChange(payment, {
      ...unchanged,
      amount: 450000,
      on: Temporal.PlainDate.from('2026-07-18'),
    })

    assert.deepEqual(change, {
      amount: null,
      detail: 'částka 45\u00a0000,00 → 4\u00a0500,00\u00a0Kč, datum 28. 7. → 18. 7. 2026',
    })
  })

  it('names the payment by its amount when the amount stayed', () => {
    let change = describePaymentChange(payment, {
      ...unchanged,
      on: Temporal.PlainDate.from('2026-07-18'),
    })

    assert.deepEqual(change, { amount: 4500000, detail: 'datum 28. 7. → 18. 7. 2026' })
  })

  it('spells out both years when the date crosses one', () => {
    let change = describePaymentChange(payment, {
      ...unchanged,
      on: Temporal.PlainDate.from('2025-12-30'),
    })

    assert.equal(change?.detail, 'datum 28. 7. 2026 → 30. 12. 2025')
  })

  it('writes the method in the words a sentence uses', () => {
    let change = describePaymentChange(payment, { ...unchanged, method: 'cash' })

    assert.equal(change?.detail, 'způsob převodem → hotově')
  })
})
