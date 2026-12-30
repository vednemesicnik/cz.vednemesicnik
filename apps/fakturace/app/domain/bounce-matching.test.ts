import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../data/fixtures.server.ts'
import type { Bounce } from '../gas/mail-bounces.server.ts'
import { describeBounce, invoiceNumberFrom, matchBounces } from './bounce-matching.ts'
import type { Invoice, InvoiceEvent } from './invoice.ts'
import { namedAuthor } from './person.ts'

/** An e-mail about the invoice as its history keeps it, at Prague's time to the minute. */
function emailedAt(at: string, overrides: Partial<InvoiceEvent> = {}): InvoiceEvent {
  return {
    amount: null,
    at: Temporal.PlainDateTime.from(at),
    by: namedAuthor('Petr Vzorový'),
    channel: 'email',
    detail: 'ucetni@skolka9.external.test',
    kind: 'sent',
    occurredOn: null,
    signer: null,
    versionNumber: 1,
    ...overrides,
  }
}

function anInvoice(overrides: Partial<Invoice> = {}): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return {
    ...issued,
    deliveryEmail: 'ucetni@skolka9.external.test',
    history: [emailedAt('2026-07-12T09:12')],
    id: 'i1',
    number: '20260014',
    sentVia: 'email',
    undelivered: null,
    ...overrides,
  }
}

function aBounce(overrides: Partial<Bounce> = {}): Bounce {
  return {
    at: '2026-07-12T07:14:00.000Z',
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

/* What Gmail itself returns: a subject of its own, without a word of the message that failed. */
describe('a failure whose subject names no invoice', () => {
  let gmail = aBounce({ subject: 'Delivery Status Notification (Failure)' })

  function matched(invoices: Invoice[], bounce = gmail): string[] {
    return matchBounces([bounce], invoices).map(({ invoiceId }) => invoiceId)
  }

  it('is about the invoice e-mailed to that address just before it', () => {
    let earlier = anInvoice({
      history: [emailedAt('2026-04-12T09:12')],
      id: 'spring',
      number: '20260007',
    })
    let elsewhere = anInvoice({
      deliveryEmail: 'ucetni@skola11.external.test',
      id: 'elsewhere',
      number: '20260013',
    })

    assert.deepEqual(matched([earlier, elsewhere, anInvoice()]), ['i1'])
  })

  it('is about none when two went to the address in those days', () => {
    let other = anInvoice({
      history: [emailedAt('2026-07-10T15:00')],
      id: 'i2',
      number: '20260013',
    })

    assert.deepEqual(matched([anInvoice(), other]), [])
  })

  it('is about none when nobody can say which address failed', () => {
    assert.deepEqual(matched([anInvoice()], { ...gmail, failedRecipient: null }), [])
  })

  /* A reminder goes to the same address, so its failure says the same of it. */
  it('counts a reminder, and leaves out a send somebody wrote down by hand', () => {
    let reminded = anInvoice({
      history: [emailedAt('2026-06-01T09:00'), emailedAt('2026-07-12T09:10', { kind: 'reminded' })],
    })
    let byHand = anInvoice({
      history: [
        emailedAt('2026-07-12T09:10', { occurredOn: Temporal.PlainDate.from('2026-07-12') }),
      ],
      id: 'by-hand',
    })

    assert.deepEqual(matched([reminded, byHand]), ['i1'])
  })

  /* The send is recorded once the mail service answers, on a clock rounded to the minute. */
  it('may come a moment before the send is recorded, not longer', () => {
    assert.deepEqual(matched([anInvoice({ history: [emailedAt('2026-07-12T09:15')] })]), ['i1'])
    assert.deepEqual(matched([anInvoice({ history: [emailedAt('2026-07-12T09:20')] })]), [])
  })
})

describe('a failure Gmail still works on', () => {
  it('is not one yet', () => {
    let delayed = aBounce({ subject: 'Delivery Status Notification (Delay)' })

    assert.deepEqual(matchBounces([delayed], [anInvoice()]), [])
  })
})

/* The mailbox keeps a failure for days, and every sweep of those days reads it again. */
describe('a failure older than the latest e-mail', () => {
  it('says nothing about it, whatever its subject', () => {
    let resent = anInvoice({
      history: [emailedAt('2026-07-12T09:12'), emailedAt('2026-07-13T08:00')],
    })
    let gmail = aBounce({ subject: 'Delivery Status Notification (Failure)' })

    assert.deepEqual(matchBounces([aBounce(), gmail], [resent]), [])
  })
})
