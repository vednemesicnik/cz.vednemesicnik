import { describe, it } from 'remix/test'

import { describeInvoiceRepositoryContract } from './invoice-repository-contract.ts'
import { createInMemoryInvoiceRepository } from './in-memory-invoice-repository.server.ts'

describeInvoiceRepositoryContract(
  'in-memory repository',
  (initial) => createInMemoryInvoiceRepository(initial),
  { describe, it },
)
