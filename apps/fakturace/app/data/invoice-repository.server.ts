import type { Database } from 'remix/data-table'

import { createCustomerStore } from './customers.server.ts'
import { createDeliveryStore } from './deliveries.server.ts'
import { createDocumentVersionStore } from './document-versions.server.ts'
import type { InvoiceRepository } from './invoice-repository.ts'
import { createInvoiceStore } from './invoices.server.ts'
import { createPaymentStore } from './payments.server.ts'
import { createPeopleStore } from './people.server.ts'
import { createRecurrenceStore } from './recurrences.server.ts'
import { createSettingsStore } from './settings.server.ts'

/**
 * The store over an opened database, put together from its parts.
 *
 * @param database Migrated and prepared (`prepareDatabase`), since the store reads its settings.
 * @param readToday The day standing orders are set up on, for a test that lives on another one.
 */
export function createInvoiceRepository(
  database: Database,
  readToday?: () => Temporal.PlainDate,
): InvoiceRepository {
  return {
    ...createCustomerStore(database),
    ...createDeliveryStore(database),
    ...createDocumentVersionStore(database),
    ...createInvoiceStore(database),
    ...createPaymentStore(database),
    ...createPeopleStore(database),
    ...createRecurrenceStore(database, readToday),
    ...createSettingsStore(database),
  }
}
