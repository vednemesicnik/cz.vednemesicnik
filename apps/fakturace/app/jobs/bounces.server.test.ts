import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { type Actor, namedAuthor } from '../domain/person.ts'
import { createSeedSettings, type RepositoryState } from '../data/fixtures.server.ts'
import { openTestStore } from '../data/test-repository.server.ts'
import type { InvoiceRepository } from '../data/invoice-repository.ts'
import { createNumberLedger } from '../domain/invoice-number.ts'
import type { Invoice } from '../domain/invoice.ts'
import type { Bounce, MailBounces } from '../gas/mail-bounces.server.ts'
import { gasFailure } from '../gas/signed-request.server.ts'
import { type BounceSweepResult, runBounceSweep, sweepBounces } from './bounces.server.ts'

const EDITOR: Actor = { displayName: 'Petr Vzorový', id: 'a1' }

/** The time as `SCRIPT__Mail__Bounces` writes it: UTC, with milliseconds. */
function scriptTime(instant: Temporal.Instant): string {
  return instant.toString({ smallestUnit: 'millisecond' })
}

/** One issued, e-mailed invoice — the only kind a bounce can be about. */
async function aRepository(issueDate = '2026-08-02'): Promise<{
  database: Database
  invoice: Invoice
  repository: InvoiceRepository
}> {
  let state: RepositoryState = {
    customers: [],
    invoices: [],
    ledger: createNumberLedger(),
    recurrences: [],
    settings: createSeedSettings(),
  }
  let { database, repository } = await openTestStore(state)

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
      dueDate: Temporal.PlainDate.from(issueDate).add({ days: 14 }),
      issueDate: Temporal.PlainDate.from(issueDate),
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
    { displayName: EDITOR.displayName, id: 'a1' },
  )
  let issued = await repository.issueInvoice(draft.id, EDITOR)
  let sent = await repository.recordSent(
    issued.id,
    {
      isByHand: false,
      on: Temporal.PlainDate.from(issueDate),
      to: 'ucetni@skolka9.external.test',
      versionNumber: 1,
      via: 'email',
    },
    namedAuthor('Petr Vzorový'),
  )

  return { database, invoice: sent, repository }
}

function answering(bounces: Bounce[]): MailBounces {
  return {
    async bounces() {
      return { bounces, ok: true }
    },
  }
}

async function swept(
  repository: InvoiceRepository,
  mailbox: MailBounces,
  at = Temporal.Now.instant(),
): Promise<BounceSweepResult> {
  let result = await sweepBounces(repository, mailbox, at)
  assert.ok(!('failed' in result))
  return result
}

function aBounce(number: string): Bounce {
  return {
    at: scriptTime(Temporal.Now.instant()),
    failedRecipient: 'ucetni@skolka9.external.test',
    messageId: 'm1',
    snippet: '550 5.1.1 ... does not exist',
    subject: `Delivery Status Notification (Failure): Faktura ${number} — spolek`,
  }
}

describe('sweeping the mailbox for failures', () => {
  it('tags the invoice the failure was about', async () => {
    let { invoice, repository } = await aRepository()

    let result = await swept(repository, answering([aBounce(invoice.number ?? '')]))

    assert.deepEqual(result.tagged, [invoice.number])
    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.undelivered?.reason, 'adresa neexistuje')
    assert.notEqual(stored?.undelivered?.at ?? null, null)
  })

  /*
   * The mailbox keeps the failure, so every sweep sees it again. Saying so once is a
   * tag; saying so every quarter of an hour is noise nobody would keep reading.
   */
  it('says nothing the second time it finds the same failure', async () => {
    let { invoice, repository } = await aRepository()
    let mailbox = answering([aBounce(invoice.number ?? '')])

    await swept(repository, mailbox)
    let second = await swept(repository, mailbox)

    assert.deepEqual(second.tagged, [])
  })

  it('counts a failure it could not pin to an invoice rather than guessing', async () => {
    let { repository } = await aRepository()

    let result = await swept(repository, answering([aBounce('20269999')]))

    assert.deepEqual(result.tagged, [])
    assert.equal(result.unmatched, 1)
  })

  /* Gmail's own notice, in the shape the script hands over: no number, and a time in UTC. */
  it('tags the invoice by the address and the time when the subject has no number', async () => {
    let { invoice, repository } = await aRepository()
    let returned = { ...aBounce(''), subject: 'Delivery Status Notification (Failure)' }

    let result = await swept(repository, answering([returned]))

    assert.deepEqual(result.tagged, [invoice.number])
  })

  it('tags in January the invoice sent on New Year’s Eve, at the moment it came back', async () => {
    let { database, invoice, repository } = await aRepository('2026-12-31')
    await database.exec(
      sql`UPDATE invoice_events SET at = '2026-12-31T22:50:00.000Z' WHERE kind = 'sent'`,
    )
    let returned = {
      ...aBounce(''),
      at: '2026-12-31T23:05:00.000Z',
      subject: 'Delivery Status Notification (Failure)',
    }

    let morning = Temporal.Instant.from('2027-01-02T08:00:00Z')
    let result = await swept(repository, answering([returned]), morning)

    assert.deepEqual(result.tagged, [invoice.number])
    let stored = await repository.getInvoice(invoice.id)
    assert.equal(stored?.undelivered?.at.toString(), '2026-12-31T23:05:00Z')
  })

  /* The mailbox keeps the failures, so nothing is lost; the run says that it could not look. */
  it('is a failed run when the service cannot be reached', async () => {
    let { repository } = await aRepository()

    let unreachable: MailBounces = {
      async bounces() {
        return gasFailure('unreachable')
      },
    }
    let report = await runBounceSweep({ bounces: unreachable, repository }, Temporal.Now.instant())

    assert.match(report?.error ?? '', /unreachable/)
  })

  /* A send that works is the answer to a bounce, so the tag comes off. */
  it('clears once the invoice goes out again', async () => {
    let { invoice, repository } = await aRepository()
    await swept(repository, answering([aBounce(invoice.number ?? '')]))

    let resent = await repository.recordSent(
      invoice.id,
      {
        isByHand: false,
        on: Temporal.PlainDate.from('2026-08-03'),
        to: 'spravne@skolka9.external.test',
        versionNumber: 1,
        via: 'email',
      },
      namedAuthor('Petr Vzorový'),
    )

    assert.equal(resent.undelivered, null)
  })
})
