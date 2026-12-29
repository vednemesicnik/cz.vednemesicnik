import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Actor } from './domain/account.ts'
import { createSeedSettings, type RepositoryState } from './data/fixtures.server.ts'
import { createInMemoryInvoiceRepository } from './data/in-memory-invoice-repository.server.ts'
import type { InvoiceRepository } from './data/invoice-repository.ts'
import { createNumberLedger } from './domain/invoice-number.ts'
import type { Invoice } from './domain/invoice.ts'
import type { Bounce, MailBounces } from './gas/mail-bounces.server.ts'
import { gasFailure } from './gas/signed-request.server.ts'
import { sweepBounces } from './bounces.server.ts'

const EDITOR: Actor = { displayName: 'Petr Vzorový', id: 'a1' }
const YEAR = 2026

/** One issued, e-mailed invoice — the only kind a bounce can be about. */
async function aRepository(): Promise<{ invoice: Invoice; repository: InvoiceRepository }> {
  let state: RepositoryState = {
    customers: [],
    invoices: [],
    ledger: createNumberLedger(),
    recurrences: [],
    settings: createSeedSettings(),
  }
  let repository = createInMemoryInvoiceRepository(state)

  let draft = await repository.createDraft(
    {
      customer: {
        city: '',
        identificationNumber: '',
        name: 'MŠ Příklad 9',
        street: '',
        taxNumber: '',
        zip: '',
      },
      customerId: null,
      deliveryEmail: 'ucetni@skolka9.external.test',
      dueDate: Temporal.PlainDate.from('2026-08-16'),
      issueDate: Temporal.PlainDate.from('2026-08-02'),
      items: [
        {
          description: 'Workshop',
          position: 1,
          quantity: 1,
          total: 100_00,
          unit: 'ks',
          unitPrice: 100_00,
        },
      ],
      note: '',
      orderNumber: '',
      delivery: 'email' as const,
      payment: 'bank' as const,
      rounding: 'none',
    },
    EDITOR.displayName,
  )
  let issued = await repository.issueInvoice(draft.id, EDITOR)
  let sent = await repository.recordSent(
    issued.id,
    {
      isByHand: false,
      on: Temporal.PlainDate.from('2026-08-02'),
      to: 'ucetni@skolka9.external.test',
      versionNumber: 1,
      via: 'email',
    },
    'Petr Vzorový',
  )

  return { invoice: sent, repository }
}

function answering(bounces: Bounce[]): MailBounces {
  return {
    async bounces() {
      return { bounces, ok: true }
    },
  }
}

function aBounce(number: string): Bounce {
  return {
    at: '2026-08-02T09:14',
    failedRecipient: 'ucetni@skolka9.external.test',
    messageId: 'm1',
    snippet: '550 5.1.1 ... does not exist',
    subject: `Delivery Status Notification (Failure): Faktura ${number} — spolek`,
  }
}

describe('sweeping the mailbox for failures', () => {
  it('tags the invoice the failure was about', async () => {
    let { invoice, repository } = await aRepository()

    let result = await sweepBounces(repository, answering([aBounce(invoice.number ?? '')]), YEAR)

    assert.deepEqual(result.tagged, [invoice.number])
    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.undelivered?.reason, 'adresa neexistuje')
    assert.equal(stored?.undelivered?.at.toString(), '2026-08-02T09:14:00')
  })

  /*
   * The mailbox keeps the failure, so every sweep sees it again. Saying so once is a
   * tag; saying so every quarter of an hour is noise nobody would keep reading.
   */
  it('says nothing the second time it finds the same failure', async () => {
    let { invoice, repository } = await aRepository()
    let mailbox = answering([aBounce(invoice.number ?? '')])

    await sweepBounces(repository, mailbox, YEAR)
    let second = await sweepBounces(repository, mailbox, YEAR)

    assert.deepEqual(second.tagged, [])
  })

  it('counts a failure it could not pin to an invoice rather than guessing', async () => {
    let { repository } = await aRepository()

    let result = await sweepBounces(repository, answering([aBounce('20269999')]), YEAR)

    assert.deepEqual(result.tagged, [])
    assert.equal(result.unmatched, 1)
  })

  /* The mailbox keeps the failures, so being late costs nothing and throwing would. */
  it('answers empty-handed when the service cannot be reached', async (testContext) => {
    let { repository } = await aRepository()
    testContext.mock.method(console, 'error', () => {})

    let unreachable: MailBounces = {
      async bounces() {
        return gasFailure('unreachable')
      },
    }
    let result = await sweepBounces(repository, unreachable, YEAR)

    assert.deepEqual(result, { tagged: [], unmatched: 0 })
  })

  /* A send that works is the answer to a bounce, so the tag comes off. */
  it('clears once the invoice goes out again', async () => {
    let { invoice, repository } = await aRepository()
    await sweepBounces(repository, answering([aBounce(invoice.number ?? '')]), YEAR)

    let resent = await repository.recordSent(
      invoice.id,
      {
        isByHand: false,
        on: Temporal.PlainDate.from('2026-08-03'),
        to: 'spravne@skolka9.external.test',
        versionNumber: 1,
        via: 'email',
      },
      'Petr Vzorový',
    )

    assert.equal(resent.undelivered, null)
  })
})
