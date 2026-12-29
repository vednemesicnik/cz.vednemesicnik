import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createSeedSettings, type RepositoryState } from './data/fixtures.server.ts'
import type { SignatureStore } from './data/signatures.server.ts'
import { createTestRepository, openTestStore } from './data/test-repository.server.ts'
import type { InvoiceRepository } from './data/invoice-repository.ts'
import type { Customer } from './domain/customer.ts'
import type { Invoice } from './domain/invoice.ts'
import { createNumberLedger } from './domain/invoice-number.ts'
import type { RecurrencePlan } from './domain/recurrence.ts'
import type { InvoicePdf } from './gas/invoice-pdf.server.ts'
import { gasFailure } from './gas/signed-request.server.ts'
import {
  fileIssuedDocuments,
  runRecurrenceTick,
  startRecurrenceScheduler,
} from './scheduler.server.ts'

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
    paused: null,
    period: 'monthly',
    startsOn: day('2026-05-01'),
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
          paused: { at: day('2026-07-10').toPlainDateTime({ hour: 9 }), by: 'Marek Vzorový' },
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

/** Nothing here issues an invoice that carries a signature. */
const NO_SIGNATURES = {} as SignatureStore

/** Nothing is issued in these ticks, so nothing is filed. */
const NO_PDF = {} as InvoicePdf

describe('startRecurrenceScheduler', () => {
  /** Counts ticks without touching a database, so the timing test stays fast. */
  function countingRepository(): { calls: () => number; repository: InvoiceRepository } {
    let calls = 0

    return {
      calls: () => calls,
      repository: {
        async runDueRecurrences(): Promise<Invoice[]> {
          calls += 1
          return []
        },
      } as unknown as InvoiceRepository,
    }
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  it('tikne hned, ne až po prvním intervalu', async () => {
    let { calls, repository } = countingRepository()

    let job = startRecurrenceScheduler({
      intervalMs: 60_000,
      pdf: NO_PDF,
      repository,
      signatures: NO_SIGNATURES,
    })
    await sleep(10)
    await job.stop()

    assert.equal(calls(), 1)
  })

  it('po zastavení už netiká', async () => {
    let { calls, repository } = countingRepository()

    let job = startRecurrenceScheduler({
      intervalMs: 5,
      pdf: NO_PDF,
      repository,
      signatures: NO_SIGNATURES,
    })
    await sleep(40)
    await job.stop()

    let afterStop = calls()
    await sleep(40)

    assert.ok(afterStop > 1, `čekal jsem víc než jeden tik, byl ${afterStop}`)
    assert.equal(calls(), afterStop)
  })

  it('PDF nese podpis toho, kdo za spolek podepisuje', async () => {
    let image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
    let { repository, signatures } = await openTestStore(aState())
    let person = await repository.recordSignIn(
      'hana@vednemesicnik.test',
      'Hana Vzorová',
      Temporal.Now.instant(),
    )
    let key = await signatures.store(image)
    await repository.savePersonSignature(person.id, { fileName: 'podpis.png', key })
    await repository.saveSettings({
      ...(await repository.getSettings()),
      signingPersonId: person.id,
    })

    let rendered = Promise.withResolvers<string>()
    let job = startRecurrenceScheduler({
      pdf: {
        async fetchPdf() {
          throw new Error('not used here')
        },
        async render(document) {
          rendered.resolve(document.html)
          return { fileId: 'f1', fileUrl: 'https://drive.example/f1', ok: true, sha256: 'a' }
        },
      },
      repository,
      signatures,
    })
    let html = await rendered.promise
    await job.stop()

    assert.ok(html.includes(`data:image/png;base64,${Buffer.from(image).toString('base64')}`))
    assert.ok(html.includes('Hana Vzorová'))
  })

  it('selhání tiku nezhodí proces a schéma běží dál', async () => {
    let calls = 0
    let repository = {
      async runDueRecurrences(): Promise<Invoice[]> {
        calls += 1
        throw new Error('databáze je pryč')
      },
    } as unknown as InvoiceRepository

    // The failures here are the point of the test, so their stack traces are noise.
    let reported: unknown[] = []
    let error = console.error
    console.error = (...args: unknown[]) => void reported.push(args)

    try {
      let job = startRecurrenceScheduler({
        intervalMs: 5,
        pdf: NO_PDF,
        repository,
        signatures: NO_SIGNATURES,
      })
      await sleep(40)
      await job.stop()
    } finally {
      console.error = error
    }

    assert.ok(calls > 1, `čekal jsem, že se to zkusí znovu, pokusů bylo ${calls}`)
    assert.equal(reported.length, calls, 'každé selhání má být nahlášené')
  })
})

describe('fileIssuedDocuments', () => {
  /** A repository that only remembers what it was asked to file. */
  function recordingRepository(): { filed: () => string[]; repository: InvoiceRepository } {
    let filed: string[] = []

    return {
      filed: () => filed,
      repository: {
        async recordDocumentVersion(id: string): Promise<Invoice> {
          filed.push(id)
          return {} as Invoice
        },
      } as unknown as InvoiceRepository,
    }
  }

  function anIssued(id: string, number: string): Invoice {
    return { id, issuer: { signature: null }, number, versions: [] } as unknown as Invoice
  }

  /** Answers for the first invoice and refuses for the rest, or the other way round. */
  function aPdf(refuse: (request: { number: string }) => boolean): InvoicePdf {
    return {
      async fetchPdf() {
        throw new Error('not used here')
      },
      async render(request) {
        if (refuse(request)) return gasFailure('drive_unavailable')

        return {
          fileId: `drive-${request.number}`,
          fileUrl: `https://drive.example/${request.number}`,
          ok: true,
          sha256: 'a'.repeat(64),
        }
      },
    }
  }

  async function renderHtml(): Promise<string> {
    return '<html lang="cs"></html>'
  }

  it('files a document for every invoice the tick issued', async () => {
    let { filed, repository } = recordingRepository()

    await fileIssuedDocuments(
      repository,
      [anIssued('i1', '20260015'), anIssued('i2', '20260016')],
      aPdf(() => false),
      renderHtml,
    )

    assert.deepEqual(filed(), ['i1', 'i2'])
  })

  /*
   * The reason each one is filed on its own. Nobody is at a screen when this runs, so
   * a single refusal that took the rest of the batch with it would be discovered a
   * month later, in the invoices that never went out.
   */
  it('does not let one refused render cost the others their documents', async () => {
    let { filed, repository } = recordingRepository()
    let logged: unknown[] = []
    let error = console.error
    console.error = (...args: unknown[]) => logged.push(args)

    try {
      await fileIssuedDocuments(
        repository,
        [anIssued('i1', '20260015'), anIssued('i2', '20260016')],
        aPdf((request) => request.number === '20260015'),
        renderHtml,
      )
    } finally {
      console.error = error
    }

    assert.deepEqual(filed(), ['i2'])
    assert.equal(logged.length, 1, 'the one that failed was said out loud')
  })
})
