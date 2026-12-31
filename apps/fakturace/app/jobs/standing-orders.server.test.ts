import * as assert from '@vednemesicnik/server-kit/assert.ts'
import type { JobRunRecord } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { TIME_ZONE } from '@vednemesicnik/server-kit/prague-time.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings, type RepositoryState } from '../data/fixtures.server.ts'
import { createTestRepository, openTestStore } from '../data/test-repository.server.ts'
import type { InvoiceRepository } from '../data/invoice-repository.ts'
import type { Customer } from '../domain/customer.ts'
import { createNumberLedger } from '../domain/invoice-number.ts'
import type { RecurrencePlan } from '../domain/recurrence.ts'
import { namedAuthor } from '../domain/person.ts'
import type { InvoicePdf, PdfRequest } from '../gas/invoice-pdf.server.ts'
import { gasFailure } from '../gas/signed-request.server.ts'
import {
  standingOrdersCallout,
  standingOrdersEvent,
  standingOrdersNote,
  writeStandingOrdersRun,
} from './standing-orders-run.ts'
import { runRecurrenceTick, runStandingOrders } from './standing-orders.server.ts'

/** The design's own day: the 1st, with a monthly plan that has been running since May. */
const REFERENCE = Temporal.PlainDate.from('2026-08-01')

function day(value: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(value)
}

function aCustomer(overrides: Partial<Customer> = {}): Customer {
  return {
    archived: false,
    ccEmail: '',
    contactName: '',
    created: null,
    delivery: 'email' as const,
    city: 'Brno',
    dueDays: 14,
    email: 'ucetni@skola11.external.test',
    founder: '',
    identificationNumber: '10000007',
    id: 'c1',
    name: 'ZŠ Příklad 11, Brno',
    note: '',
    payment: 'bank' as const,
    phone: '',
    rounding: 'none' as const,
    street: 'Příkladná 11',
    taxNumber: '',
    updated: null,
    zip: '000 11',
    ...overrides,
  }
}

function aPlan(overrides: Partial<RecurrencePlan> = {}): RecurrencePlan {
  return {
    created: null,
    customerId: 'c1',
    end: { kind: 'when-switched-off' },
    ended: null,
    id: 'r1',
    issued: 3,
    items: [
      {
        description: 'Vedení kroužku školních médií — {mesic} {rok}',
        position: 1,
        quantity: 1,
        unit: 'ks',
        unitPrice: 840000,
      },
    ],
    lastIssuedOn: day('2026-07-01'),
    name: 'Vedení kroužku školních médií',
    orderNumber: '',
    outcome: 'issued',
    owesFrom: null,
    paused: null,
    period: 'monthly',
    startsOn: day('2026-05-01'),
    updated: null,
    waitingSince: null,
    ...overrides,
  }
}

function aState(state: Partial<RepositoryState> = {}): RepositoryState {
  return {
    customers: [aCustomer()],
    invoices: [],
    ledger: createNumberLedger(),
    recurrences: [aPlan()],
    settings: createSeedSettings(),
    ...state,
  }
}

function aRepository(state: Partial<RepositoryState> = {}): Promise<InvoiceRepository> {
  return createTestRepository(aState(state))
}

const REASON = 'Vystaveno omylem'

describe('runRecurrenceTick', () => {
  it('vystaví fakturu, kterou pravidlo na dnešek slíbilo', async () => {
    let result = await runRecurrenceTick(await aRepository(), REFERENCE)

    assert.equal(result.issued.length, 1)
    assert.equal(result.drafted.length, 0)

    let [invoice] = result.issued
    assert.notEqual(invoice!.number, null)
    // Dated the day it was due, not the day the tick happened to run.
    assert.equal(invoice!.issueDate.toString(), '2026-08-01')
  })

  it('doplní {mesic} podle data vystavení, ne podle dne založení pravidla', async () => {
    let result = await runRecurrenceTick(await aRepository(), REFERENCE)

    assert.equal(
      result.issued[0]!.items[0]!.description,
      'Vedení kroužku školních médií — srpen 2026',
    )
  })

  it('nechá koncept, když odběrateli chybí adresa', async () => {
    let repository = await aRepository({
      customers: [aCustomer({ street: '', zip: '' })],
    })

    let result = await runRecurrenceTick(repository, REFERENCE)

    assert.equal(result.issued.length, 0)
    assert.equal(result.drafted.length, 1)
    // No number spent on a document nobody can send.
    assert.equal(result.drafted[0]!.number, null)
  })

  it('nechá koncept, když si to pravidlo samo přeje', async () => {
    let repository = await aRepository({ recurrences: [aPlan({ outcome: 'draft' })] })

    let result = await runRecurrenceTick(repository, REFERENCE)

    assert.equal(result.issued.length, 0)
    assert.equal(result.drafted.length, 1)
  })

  it('nevystaví nic za pozastavené pravidlo', async () => {
    let repository = await aRepository({
      recurrences: [
        aPlan({
          paused: {
            at: day('2026-07-10')
              .toZonedDateTime({ plainTime: '09:00', timeZone: TIME_ZONE })
              .toInstant(),
            by: namedAuthor('Marek Vzorový'),
          },
        }),
      ],
    })

    let result = await runRecurrenceTick(repository, REFERENCE)

    assert.equal(result.issued.length, 0)
    assert.equal(result.drafted.length, 0)
  })

  /*
   * The property the hourly interval leans on. If this ever stops holding, the schedule
   * silently starts writing an invoice an hour for the rest of the day.
   */
  it('je idempotentní — druhý běh téhož dne nenapíše nic', async () => {
    let repository = await aRepository()

    let first = await runRecurrenceTick(repository, REFERENCE)
    let second = await runRecurrenceTick(repository, REFERENCE)

    assert.equal(first.issued.length, 1)
    assert.equal(second.issued.length, 0)
    assert.equal(second.drafted.length, 0)
  })

  it('zmeškané termíny nedohání — po měsících mimo provoz vystaví jednu, ne pět', async () => {
    let repository = await aRepository({
      recurrences: [aPlan({ lastIssuedOn: day('2026-03-01') })],
    })

    let result = await runRecurrenceTick(repository, REFERENCE)

    assert.equal(result.issued.length, 1)
    assert.equal(result.issued[0]!.issueDate.toString(), '2026-08-01')
  })
})

/** 8:00 on the 1st in Prague. */
const MORNING = Temporal.Instant.from('2026-08-01T06:00:00Z')

/** The converter, with what it was asked to render; `refuses` names the numbers it chokes on. */
function aConverter(refuses: string[] = []): { pdf: InvoicePdf; rendered: PdfRequest[] } {
  let rendered: PdfRequest[] = []
  let pdf: InvoicePdf = {
    async fetchPdf() {
      throw new Error('not used here')
    },
    async render(request) {
      if (refuses.includes(request.number)) return gasFailure('drive_unavailable')
      rendered.push(request)
      return {
        fileId: `drive-${request.number}`,
        fileUrl: `https://drive.external.test/${request.number}`,
        ok: true,
        sha256: 'a'.repeat(64),
      }
    },
  }
  return { pdf, rendered }
}

describe('a run of the standing orders', () => {
  /* Whoever is appointed is in a group here; `standing-orders-signer.server.test.ts` has the rest. */
  async function aJob(state: Partial<RepositoryState> = {}) {
    let { repository, signatures } = await openTestStore(aState(state))
    let reported: unknown[] = []
    let run = (pdf: InvoicePdf) =>
      runStandingOrders(
        {
          askSignerStanding: async () => 'member',
          pdf,
          reportError: (error) => void reported.push(error),
          repository,
          signatures,
        },
        MORNING,
      )
    return { reported, repository, run, signatures }
  }

  it('issues what is due and files its document', async () => {
    let { repository, run } = await aJob()
    let { pdf, rendered } = aConverter()

    let { error } = await run(pdf)

    assert.equal(error, null)
    let [invoice] = await repository.listInvoices(2026)
    assert.deepEqual(
      rendered.map(({ number }) => number),
      [invoice?.number],
    )
    assert.equal(invoice?.versions.length, 1)
  })

  /* The process died after the invoice was written and before its document was. */
  it('files what a run that died halfway left, and issues it no second time', async () => {
    let { repository, run } = await aJob()
    let { issued } = await runRecurrenceTick(repository, REFERENCE)
    let { pdf, rendered } = aConverter()

    await run(pdf)
    await run(pdf)

    let invoices = await repository.listInvoices(2026)
    assert.deepEqual(
      invoices.map(({ id }) => id),
      [issued[0]?.id],
    )
    assert.equal(invoices[0]?.versions.length, 1)
    assert.equal(rendered.length, 1)
  })

  it('names the invoice it could not file, files the others, and tries again', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let { reported, repository, run } = await aJob({
      recurrences: [aPlan(), aPlan({ id: 'r2', name: 'Druhý kroužek' })],
    })
    let { issued } = await runRecurrenceTick(repository, REFERENCE)
    let [first, second] = issued.map(({ number }) => number ?? '')
    let choking = aConverter([first!])

    let report = await run(choking.pdf)

    assert.deepEqual(
      choking.rendered.map(({ number }) => number),
      [second],
    )
    assert.ok(report.error?.includes(first!))
    assert.deepEqual(JSON.parse(report.summary ?? '').unfiled, [first])
    /* The service refused, which is its trouble and no bug of this app. */
    assert.equal(reported.length, 0)

    let recovered = aConverter()
    assert.equal((await run(recovered.pdf)).error, null)
    assert.deepEqual(
      recovered.rendered.map(({ number }) => number),
      [first],
    )
  })

  /* The edit files a document of its own, and the older content must not become the newer version. */
  it('drops its document when somebody edited the invoice while it was rendered', async () => {
    let { repository, run } = await aJob()
    let { issued } = await runRecurrenceTick(repository, REFERENCE)
    let { id } = issued[0]!
    let { pdf, rendered } = aConverter()
    let editedMeanwhile: InvoicePdf = {
      ...pdf,
      async render(request) {
        let invoice = await repository.getInvoice(id)
        await repository.updateInvoice(
          id,
          { ...invoice!, note: 'Opraveno' },
          namedAuthor('Petr Vzorový'),
        )
        return pdf.render(request)
      },
    }

    assert.equal((await run(editedMeanwhile)).error, null)

    assert.equal(rendered.length, 1)
    assert.equal((await repository.getInvoice(id))?.versions.length, 0)
  })

  /* Whoever issued by hand is at a screen, which says itself that the document is missing. */
  it('leaves alone what a person issued, a draft and a cancelled invoice', async () => {
    let { repository, run } = await aJob({
      recurrences: [aPlan(), aPlan({ id: 'r2', name: 'Druhý kroužek', outcome: 'draft' })],
    })
    let { drafted, issued } = await runRecurrenceTick(repository, REFERENCE)
    await repository.issueInvoice(drafted[0]!.id, { displayName: 'Petr Vzorový', id: 'a1' })
    await repository.cancelInvoice(issued[0]!.id, REASON, namedAuthor('Petr Vzorový'))
    let { pdf, rendered } = aConverter()

    assert.equal((await run(pdf)).error, null)

    assert.deepEqual(rendered, [])
  })

  it('puts the signature of whoever signs for the association into the document', async () => {
    let image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
    let { repository, run, signatures } = await aJob()
    let person = await repository.recordSignIn('hana@vednemesicnik.test', 'Hana Vzorová', MORNING)
    let key = await signatures.store(image)
    await repository.savePersonSignature(person.id, { fileName: 'podpis.png', key })
    await repository.saveSettings({
      ...(await repository.getSettings()),
      signingPersonId: person.id,
    })
    let { pdf, rendered } = aConverter()

    await run(pdf)

    let html = rendered[0]?.html ?? ''
    assert.ok(html.includes(`data:image/png;base64,${Buffer.from(image).toString('base64')}`))
    assert.ok(html.includes('Hana Vzorová'))
  })
})

describe('what a run says of the documents it could not file', () => {
  function aRun(unfiled: string[] | null): JobRunRecord {
    return {
      error: 'x',
      finishedAt: MORNING,
      intervalMinutes: 60,
      outcome: 'failed',
      startedAt: MORNING,
      summary: unfiled === null ? null : writeStandingOrdersRun({ unfiled }),
    }
  }

  it('names the invoices in the history and counts them in the list', () => {
    assert.match(standingOrdersEvent(aRun(['20260014'])) ?? '', /20260014/)
    assert.match(standingOrdersCallout(aRun(['20260014', '20260015'])) ?? '', /20260014, 20260015/)
    assert.match(standingOrdersNote(aRun(['20260014', '20260015'])) ?? '', /^2.faktury/)
  })

  it('has no word of its own for a run that threw or missed none', () => {
    for (let run of [aRun(null), aRun([])]) {
      assert.equal(standingOrdersEvent(run), null)
      assert.equal(standingOrdersCallout(run), null)
      assert.equal(standingOrdersNote(run), null)
    }
  })
})
