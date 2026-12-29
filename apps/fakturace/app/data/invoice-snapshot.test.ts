import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Invoice } from '../domain/invoice.ts'
import { createSeedState } from './fixtures.server.ts'
import { invoiceFromSnapshot, snapshotText } from './invoice-snapshot.ts'

const DAY = Temporal.PlainDate.from('2026-07-30')

/** Every field that holds a date filled in, which no real invoice has at once. */
function withEveryDate(): Invoice {
  let invoice = createSeedState(DAY).invoices.find((each) => each.payments.length > 0)
  assert.ok(invoice, 'the fixtures no longer hold a paid invoice')

  let act = { actKey: null, on: DAY, reason: 'Důvod' }
  let full: Invoice = {
    ...invoice,
    cancelledOn: DAY,
    history: invoice.history.map((event) => ({ ...event, occurredOn: DAY })),
    printedOn: DAY,
    refund: { actKey: null, on: DAY },
    returnedForCorrection: act,
    sentOn: DAY,
    undelivered: {
      at: Temporal.PlainDateTime.from('2026-07-30T10:24'),
      reason: 'adresa neexistuje',
    },
    writeOff: act,
  }

  return {
    ...full,
    versions: [
      {
        createdAt: Temporal.PlainDateTime.from('2026-07-30T11:00'),
        createdBy: 'Marek Vzorový',
        fileId: 'drive-1',
        fileName: 'faktura.pdf',
        fileUrl: 'https://drive.example/1',
        id: 'v00000000000000000000001',
        invoiceId: full.id,
        sha256: 'a'.repeat(64),
        sizeBytes: 84_000,
        snapshot: full,
        versionNumber: 1,
      },
    ],
  }
}

describe('the snapshot of a filed document', () => {
  it('comes back as the invoice it was taken of, every date a date', () => {
    let invoice = withEveryDate()

    assert.deepEqual(invoiceFromSnapshot(snapshotText(invoice)), invoice)
  })

  it('leaves a name that looks like a date a name', () => {
    let invoice = withEveryDate()
    invoice.customer.name = '2026-07-30'

    assert.equal(invoiceFromSnapshot(snapshotText(invoice)).customer.name, '2026-07-30')
  })
})
