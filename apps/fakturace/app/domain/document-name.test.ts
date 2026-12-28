import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedState } from '../data/fixtures.server.ts'
import { documentFileName } from './document-name.ts'
import type { Invoice } from './invoice.ts'

const REFERENCE = Temporal.PlainDate.from('2026-07-28')

function anInvoice(): Invoice {
  let invoice = createSeedState(REFERENCE).invoices.find(
    (candidate) => candidate.status === 'sent' && candidate.number !== null,
  )
  assert.ok(invoice !== undefined, 'the fixture set must contain a sent invoice')
  return invoice
}

/**
 * What the document is called — on Drive and in the customer's mailbox, one name for both.
 *
 * It is composed from the number and reads nothing else, so what is worth pinning is not the
 * mechanism but the two things a later change could quietly break: that no version reaches
 * the name, and what a corrective document ends up called.
 */
describe('what the document file is called', () => {
  it('names it after the document, with no version in sight', () => {
    let invoice = anInvoice()

    assert.equal(documentFileName(invoice), `faktura-${invoice.number}.pdf`)
    assert.doesNotMatch(documentFileName(invoice), /verze/)
  })

  /*
   * `7i` builds the whole difference on a corrective document not being a demand for
   * payment, and the file name is the first thing the reader sees — so it must not open
   * with the word that says the opposite.
   */
  it('names a corrective document for what it is', () => {
    let corrective = { ...anInvoice(), number: 'ODD20260003', series: 'correction' as const }

    assert.equal(documentFileName(corrective), 'opravny-doklad-ODD20260003.pdf')
  })

  /* Off `series`, not off the prefix: the prefix belongs to the run and a run can be
     renumbered, which would silently rename every document with it. */
  it('reads the kind off the document, not off its number', () => {
    let odd = { ...anInvoice(), number: 'ODD20260003' }

    assert.equal(documentFileName(odd), 'faktura-ODD20260003.pdf')
  })
})
