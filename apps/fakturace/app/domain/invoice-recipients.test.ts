import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings, createSeedState } from '../data/fixtures.server.ts'
import type { Customer } from './customer.ts'
import type { Invoice, Settings } from './invoice.ts'
import {
  deliveryRecipients,
  keptCopies,
  recipientLine,
  undeliveredAddresses,
} from './invoice-recipients.ts'

function anInvoice(overrides: Partial<Invoice> = {}): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, deliveryEmail: 'ucetni@skola10.external.test', ...overrides }
}

function aCustomer(ccEmail: string): Customer {
  return { ccEmail } as Customer
}

function settingsWith(email: string): Settings {
  let settings = createSeedSettings()
  return { ...settings, supplier: { ...settings.supplier, email } }
}

const OURS = settingsWith('fakturace@vednemesicnik.test')

describe('who receives the invoice', () => {
  it('addresses the customer and copies both sides', () => {
    let recipients = deliveryRecipients(
      anInvoice(),
      aCustomer('reditel@skola10.external.test'),
      OURS,
    )

    assert.equal(recipients.to, 'ucetni@skola10.external.test')
    assert.deepEqual(recipients.copies, [
      { address: 'reditel@skola10.external.test', source: 'customer' },
      { address: 'fakturace@vednemesicnik.test', source: 'us' },
    ])
  })

  /* Theirs first: the list answers "who on the other side sees this". */
  it('puts the customer copy before ours', () => {
    let recipients = deliveryRecipients(
      anInvoice(),
      aCustomer('reditel@skola10.external.test'),
      OURS,
    )

    assert.deepEqual(
      recipients.copies.map((copy) => copy.source),
      ['customer', 'us'],
    )
  })

  it('leaves the row out when the customer has no copy address', () => {
    let recipients = deliveryRecipients(anInvoice(), aCustomer(''), OURS)

    assert.deepEqual(
      recipients.copies.map((copy) => copy.source),
      ['us'],
    )
  })

  /* One e-mail, not two — and the list must not claim otherwise. */
  it('does not list an address twice', () => {
    let recipients = deliveryRecipients(
      anInvoice(),
      aCustomer('UCETNI@skola10.external.test'),
      OURS,
    )

    assert.deepEqual(recipients.copies, [{ address: 'fakturace@vednemesicnik.test', source: 'us' }])
  })

  it('answers an empty recipient when the invoice has no address', () => {
    let recipients = deliveryRecipients(anInvoice({ deliveryEmail: '' }), aCustomer(''), OURS)

    assert.equal(recipients.to, '')
  })
})

describe('taking a copy off for one send', () => {
  it('drops what the person removed and keeps the rest', () => {
    let { copies } = deliveryRecipients(
      anInvoice(),
      aCustomer('reditel@skola10.external.test'),
      OURS,
    )

    let kept = keptCopies(copies, ['fakturace@vednemesicnik.test'])

    assert.deepEqual(
      kept.map((copy) => copy.address),
      ['reditel@skola10.external.test'],
    )
  })

  /* Only ever takes away: the form cannot smuggle in an address never offered. */
  it('cannot add anything', () => {
    let kept = keptCopies([{ address: 'a@external.test', source: 'us' }], ['nikdo@external.test'])

    assert.deepEqual(kept, [{ address: 'a@external.test', source: 'us' }])
  })
})

describe('what the history says it went to', () => {
  it('names the copies alongside the recipient', () => {
    let recipients = deliveryRecipients(
      anInvoice(),
      aCustomer('reditel@skola10.external.test'),
      OURS,
    )

    assert.equal(
      recipientLine(recipients),
      'ucetni@skola10.external.test (kopie: reditel@skola10.external.test, fakturace@vednemesicnik.test)',
    )
  })

  it('says just the address when nobody was copied', () => {
    assert.equal(
      recipientLine({ copies: [], to: 'ucetni@skola10.external.test' }),
      'ucetni@skola10.external.test',
    )
  })
})

/*
 * `8b`: "nedoručení kopie se hlásí, ale stav dokladu na Nedoručeno nepřepíná — o tom
 * rozhoduje jen adresa v Komu." The tag says the customer does not have the invoice, and
 * a head teacher's full mailbox says nothing about whether the bookkeeper got it.
 */
describe('whose failure means the invoice did not arrive', () => {
  it('is the addressee, and nobody else', () => {
    let recipients = deliveryRecipients(
      anInvoice(),
      aCustomer('reditel@skola10.external.test'),
      OURS,
    )

    assert.deepEqual(undeliveredAddresses(recipients), ['ucetni@skola10.external.test'])
  })

  it('is nobody when there was no addressee', () => {
    assert.deepEqual(undeliveredAddresses({ copies: [], to: '' }), [])
  })
})
