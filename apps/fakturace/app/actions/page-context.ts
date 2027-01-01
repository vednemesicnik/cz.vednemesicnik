import type { InvoiceRepository } from '../data/invoice-repository.ts'
import type { Editor } from '../middleware/auth.server.ts'
import { Repository } from '../middleware/repository.server.ts'
import type { AppContext } from '../router.ts'

/** What a page drawn by several actions reads of theirs. Loose, since the actions' contexts differ. */
export type PageContext = {
  auth: { identity: Editor }
  get(key: unknown): unknown
  render: AppContext['render']
  url: URL
}

export function repositoryOf(context: PageContext): InvoiceRepository {
  return context.get(Repository) as InvoiceRepository
}
