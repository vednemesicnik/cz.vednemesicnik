import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../data/fixtures.server.ts'
import type { Bounce } from '../gas/mail-bounces.server.ts'
import { describeBounce, invoiceNumberFrom, matchBounces } from './bounce-matching.ts'
import type { Invoice } from './invoice.ts'

function anInvoice(overrides: Partial<Invoice> = {}): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return {
    ...issued,
    deliveryEmail: 'ucetni@skolka9.external.test',
    id: 'i1',
    number: '20260014',
    sentVia: 'email',
    undelivered: null,
    ...overrides,
  }
}

function aBounce(overrides: Partial<Bounce> = {}): Bounce {
  return {
    at: '2026-07-12T09:14',
    failedRecipient: 'ucetni@skolka9.external.test',
    messageId: 'm1',
    snippet: '550 5.1.1 The email account that you tried to reach does not exist.',
    subject: 'Delivery Status Notification (Failure): Faktura 20260014 — Vedneměsíčník, z. s.',
    ...overrides,
  }
}

describe('reading the invoice number out of a bounced subject', () => {
  it('finds it in the subject this app sends', () => {
    assert.equal(invoiceNumberFrom('Faktura 20260014 — Vedneměsíčník, z. s.'), '20260014')
  })

  it('finds it under the corrected subject too', () => {
    assert.equal(invoiceNumberFrom('Opravená faktura 20260013 — spolek'), '20260013')
  })

  /* A corrective document carries a prefix, and it is part of the number. */
  it('keeps the prefix of a corrective document', () => {
    assert.equal(invoiceNumberFrom('Faktura ODD20260003 — spolek'), 'ODD20260003')
  })

  it('answers nothing when there is no number to find', () => {
    assert.equal(invoiceNumberFrom('Out of office'), null)
  })
})

describe('naming the failure for the row', () => {
  it('recognises an address that does not exist', () => {
    assert.equal(describeBounce('550 5.1.1 ... does not exist'), 'adresa neexistuje')
  })

  it('recognises a full mailbox', () => {
    assert.equal(describeBounce('552 Mailbox full, over quota'), 'plná schránka')
  })

  /* Promising nothing it cannot keep beats guessing at an unfamiliar failure. */
  it('falls back to a phrase that is true of every failure', () => {
    assert.equal(describeBounce('something nobody has seen before'), 'e‑mail se vrátil')
  })
})

describe('matching bounces to invoices', () => {
  it('pins the failure on the invoice whose number is in the subject', () => {
    let matches = matchBounces([aBounce()], [anInvoice()])

    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.invoiceId, 'i1')
    assert.equal(matches[0]?.reason, 'adresa neexistuje')
    assert.equal(matches[0]?.at.toString(), '2026-07-12T09:14:00')
  })

  /*
   * The reason the number decides rather than the address: the same school is billed
   * four times a year to the same address, and three of those four were delivered.
   */
  it('does not spread one failure across every invoice to that address', () => {
    let matches = matchBounces(
      [aBounce()],
      [anInvoice(), anInvoice({ id: 'i2', number: '20260020' })],
    )

    assert.deepEqual(
      matches.map((match) => match.invoiceId),
      ['i1'],
    )
  })

  /* A number in a subject that went somewhere else is a coincidence, not a bounce. */
  it('drops a match whose address disagrees with where the invoice went', () => {
    let matches = matchBounces([aBounce({ failedRecipient: 'nekdo@external.test' })], [anInvoice()])

    assert.deepEqual(matches, [])
  })

  /* The service says outright that it cannot always recover one. */
  it('accepts a failure the service could not read an address out of', () => {
    let matches = matchBounces([aBounce({ failedRecipient: null })], [anInvoice()])

    assert.equal(matches.length, 1)
  })

  it('leaves a failure it cannot pin down alone', () => {
    let matches = matchBounces([aBounce({ subject: 'Undelivered mail' })], [anInvoice()])

    assert.deepEqual(matches, [])
  })

  /* An invoice handed over in person has no send that could have failed. */
  it('ignores an invoice that never went out by e-mail', () => {
    let matches = matchBounces([aBounce()], [anInvoice({ sentVia: 'post' })])

    assert.deepEqual(matches, [])
  })

  it('says one thing per invoice, however many failures came back', () => {
    let matches = matchBounces([aBounce(), aBounce({ messageId: 'm2' })], [anInvoice()])

    assert.equal(matches.length, 1)
  })
})

/*
 * `8b`: "nedoručení kopie se hlásí, ale stav dokladu na Nedoručeno nepřepíná — o tom
 * rozhoduje jen adresa v Komu." The tag says the customer does not have the invoice, and
 * a head teacher's full mailbox says nothing about whether the bookkeeper received it.
 */
describe('a failure to a copy address', () => {
  it('does not tag the invoice', () => {
    let matches = matchBounces(
      [aBounce({ failedRecipient: 'reditel@skolka9.external.test' })],
      [anInvoice({ deliveryEmail: 'ucetni@skolka9.external.test' })],
    )

    assert.deepEqual(matches, [])
  })

  /* And the addressee's own failure still does, on the same invoice. */
  it('leaves the addressee own failure alone', () => {
    let matches = matchBounces([aBounce()], [anInvoice()])

    assert.equal(matches.length, 1)
  })
})
