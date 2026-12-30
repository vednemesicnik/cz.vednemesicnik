import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { issued } from '../../data/test-data.server.ts'
import type { Invoice } from '../../domain/invoice.ts'
import { remindedText } from './overdue-text.ts'

const TODAY = Temporal.PlainDate.from('2026-12-30')

async function lateInvoice(days: number, reminders: number): Promise<Invoice> {
  let { invoice } = await issued()
  return { ...invoice, dueDate: TODAY.subtract({ days }), number: '20260008', reminders }
}

function said(toRemind: Invoice, invoiceCount: number): string {
  return remindedText({ amount: 100, days: 24, invoiceCount, toRemind }, TODAY).replaceAll(
    '\u00a0',
    ' ',
  )
}

describe('the invoice a reminder is offered for', () => {
  it('is named alone when it is the only late one', async () => {
    assert.equal(
      said(await lateInvoice(24, 0), 1),
      'K faktuře 20260008 můžete poslat upomínku. Zatím k ní neodešla žádná upomínka.',
    )
    assert.equal(
      said(await lateInvoice(24, 1), 1),
      'K faktuře 20260008 můžete poslat upomínku. Už k ní odešla 1 upomínka.',
    )
  })

  it('is the longest late one of several', async () => {
    assert.equal(
      said(await lateInvoice(24, 2), 3),
      'Upomínku můžete poslat k faktuře 20260008, která je po splatnosti nejdéle. Už k ní odešly 2 upomínky.',
    )
  })

  it('says its own days when an older one is passed over', async () => {
    assert.equal(
      said(await lateInvoice(12, 0), 2),
      'Upomínku můžete poslat k faktuře 20260008, která je 12 dní po splatnosti. Zatím k ní neodešla žádná upomínka.',
    )
  })
})
