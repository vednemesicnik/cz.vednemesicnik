import type { CustomerDraft } from '../domain/customer.ts'
import type { DocumentVersionDraft } from '../domain/document-version.ts'
import type { Invoice, InvoiceDraft } from '../domain/invoice.ts'
import { createNumberLedger } from '../domain/invoice-number.ts'
import type { Actor } from '../domain/person.ts'
import type { RecurrencePlanDraft } from '../domain/recurrence.ts'
import { createSeedSettings, type RepositoryState } from './fixtures.server.ts'
import type { InvoiceRepository } from './invoice-repository.ts'
import { createTestRepository, openTestStore } from './test-repository.server.ts'

/* What the tests of the store start from: an empty association and the drafts they write into it. */

export const REFERENCE = Temporal.PlainDate.from('2026-07-28')
export const AUGUST = Temporal.PlainDate.from('2026-08-01')
export const ISSUED_BY = 'Testovací editor'

/** Nobody the store holds, so what they issue carries no signature. */
export const EDITOR: Actor = { displayName: ISSUED_BY, id: 'a1' }

/** The seed's settings and nothing else. */
export function emptyState(): RepositoryState {
  return {
    customers: [],
    invoices: [],
    ledger: createNumberLedger(),
    recurrences: [],
    settings: createSeedSettings(),
  }
}

export function emptyRepository(): Promise<InvoiceRepository> {
  return createTestRepository(emptyState())
}

export function draft(overrides: Partial<InvoiceDraft> = {}): InvoiceDraft {
  return {
    customer: {
      city: 'Praha 1',
      identificationNumber: '',
      name: 'Testovací odběratel',
      street: '',
      taxNumber: '',
      zip: '',
    },
    customerId: null,
    delivery: 'email' as const,
    deliveryEmail: '',
    dueDate: REFERENCE.add({ days: 14 }),
    issueDate: REFERENCE,
    items: [
      {
        description: 'Položka',
        position: 1,
        quantity: 2,
        total: 20000,
        unit: 'ks',
        unitPrice: 10000,
      },
    ],
    note: '',
    orderNumber: '',
    payment: 'bank' as const,
    rounding: 'none' as const,
    ...overrides,
  }
}

/** The common setup: a draft that has been issued and therefore has a number. */
export async function issued(given?: InvoiceRepository, overrides: Partial<InvoiceDraft> = {}) {
  let repository = given ?? (await emptyRepository())
  let created = await repository.createDraft(draft(overrides), ISSUED_BY)
  return { invoice: await repository.issueInvoice(created.id, EDITOR), repository }
}

/**
 * One rendered PDF, as the caller hands it over after the render came back.
 *
 * `id` is the caller's, minted before the render and used as its idempotency key,
 * so the tests below can hand the same one over twice on purpose.
 */
export function rendered(
  invoice: Invoice,
  overrides: Partial<DocumentVersionDraft> = {},
): DocumentVersionDraft {
  return {
    createdBy: ISSUED_BY,
    fileId: 'drive-file-1',
    fileName: 'faktura-20260001.pdf',
    fileUrl: 'https://drive.example/drive-file-1',
    id: 'dv1',
    sha256: 'a'.repeat(64),
    sizeBytes: 84_000,
    snapshot: invoice,
    ...overrides,
  }
}

/** A customer complete enough to invoice, which is the interesting default. */
export function customer(overrides: Partial<CustomerDraft> = {}): CustomerDraft {
  return {
    ccEmail: '',
    city: 'Praha 4',
    contactName: '',
    delivery: 'email',
    dueDays: null,
    email: 'hospodarka@skola11.external.test',
    founder: '',
    identificationNumber: '10000006',
    name: 'ZŠ Příklad 11',
    note: '',
    payment: 'bank',
    phone: '',
    rounding: 'none' as const,
    street: 'Příkladná 12',
    taxNumber: '',
    zip: '000 06',
    ...overrides,
  }
}

/** The design's plan from `1p` (40 Odběratel - opakování): monthly, from the 1st, `{mesic} {rok}`
    in the line. */
export function plan(overrides: Partial<RecurrencePlanDraft> = {}): RecurrencePlanDraft {
  return {
    end: { kind: 'when-switched-off' },
    items: [
      {
        description: 'Vedení kroužku školních médií — {mesic} {rok}',
        position: 1,
        quantity: 1,
        unit: 'ks',
        unitPrice: 450000,
      },
    ],
    name: 'Vedení kroužku školních médií',
    orderNumber: '',
    outcome: 'issued',
    period: 'monthly',
    startsOn: Temporal.PlainDate.from('2026-08-01'),
    ...overrides,
  }
}

/** A customer with a plan against it, which is what every case here starts from. */
export async function planned(
  customerOverrides: Partial<CustomerDraft> = {},
  planOverrides: Partial<RecurrencePlanDraft> = {},
) {
  let { repository, signatures } = await openTestStore(emptyState())
  let saved = await repository.createCustomer(customer(customerOverrides), ISSUED_BY)
  let stored = await repository.createRecurrencePlan(saved.id, plan(planOverrides))

  return { customer: saved, plan: stored, repository, signatures }
}
