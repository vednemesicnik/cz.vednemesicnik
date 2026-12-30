import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../../../data/fixtures.server.ts'
import type { Invoice, InvoiceEvent } from '../../../domain/invoice.ts'
import { namedAuthor } from '../../../domain/person.ts'
import { sendOfVersion } from './send-of-version.ts'

const EDITOR = 'Eva Vzorová'

/** An issued invoice out of the fixtures, with a history written by the case at hand. */
function anInvoice(history: InvoiceEvent[]): Invoice {
  let issued = createSeedState().invoices.find((invoice) => invoice.number !== null)
  assert.ok(issued, 'the fixtures no longer contain an issued invoice')

  return { ...issued, history }
}

function anEvent(overrides: Partial<InvoiceEvent> = {}): InvoiceEvent {
  return {
    amount: null,
    at: Temporal.PlainDateTime.from('2026-07-09T09:12'),
    by: namedAuthor(EDITOR),
    channel: 'email',
    detail: '',
    kind: 'sent',
    occurredOn: null,
    signer: null,
    versionNumber: 1,
    ...overrides,
  }
}

/**
 * Which day a version reached the customer, read back out of the history.
 *
 * The row prints *odeslána 9. 7. 2026* off this, and the answer decides what the reader
 * believes about a document they can no longer download — so what is worth pinning is the
 * three ways it can quietly say the wrong day: an entry that is about a different version,
 * an entry that is not a send at all, and a version that went out twice.
 */
describe('when a version went out', () => {
  it('answers with the day the send is stamped with', () => {
    let invoice = anInvoice([anEvent()])

    assert.equal(
      sendOfVersion(invoice, 1)?.toString(),
      Temporal.PlainDateTime.from('2026-07-09T09:12').toString(),
    )
  })

  /* A version that was never sent is a real state — `5c` files one on issuing, and the row
     then reads *vystavena* off `createdAt` instead. Null is what makes that branch reachable. */
  it('answers null when the document never went out', () => {
    let invoice = anInvoice([anEvent({ kind: 'issued', versionNumber: null })])

    assert.equal(sendOfVersion(invoice, 1), null)
  })

  it('ignores a send of another version', () => {
    let invoice = anInvoice([anEvent({ versionNumber: 2 })])

    assert.equal(sendOfVersion(invoice, 1), null)
  })

  /*
   * A reminder carries the version it was about, so an entry naming version 1 is not
   * necessarily the day version 1 was handed over. Only `sent` is.
   */
  it('reads sending, not every entry that names a version', () => {
    let invoice = anInvoice([anEvent({ kind: 'reminded' }), anEvent({ kind: 'refiled' })])

    assert.equal(sendOfVersion(invoice, 1), null)
  })

  /*
   * The newest wins, and the order the entries happen to be in must not decide it: the same
   * version goes out again whenever a send is repeated, and the row is about the copy the
   * customer holds now.
   */
  it('takes the latest send when the same version went out twice', () => {
    let earlier = anEvent({ at: Temporal.PlainDateTime.from('2026-07-09T09:12') })
    let later = anEvent({ at: Temporal.PlainDateTime.from('2026-07-21T16:40') })

    assert.equal(sendOfVersion(anInvoice([earlier, later]), 1)?.toString(), later.at.toString())
    assert.equal(sendOfVersion(anInvoice([later, earlier]), 1)?.toString(), later.at.toString())
  })
})
