import { createContextKey, type Middleware } from 'remix/router'

import { createInvoiceRepository } from '../data/invoice-repository.server.ts'
import type { InvoiceRepository } from '../data/invoice-repository.ts'
import { defaultDatabase } from './database.server.ts'

/**
 * Read with `context.get(Repository)`, or the `context.repository` shorthand.
 *
 * No default value on purpose: reading it before `loadRepository()` has run should
 * fail loudly rather than hand back a second, empty store.
 */
export const Repository = createContextKey<InvoiceRepository>()

let shared: InvoiceRepository | null = null

/**
 * The one store the process runs on, built on first use.
 *
 * Exported because the request path is not the only thing that needs it: the recurrence scheduler
 * in `app/scheduler.server.ts` writes invoices with no request in sight, and it must write them
 * into the same database the pages read from.
 */
export function defaultRepository(): InvoiceRepository {
  shared ??= createInvoiceRepository(defaultDatabase())
  return shared
}

/**
 * Puts the invoice store on the request context: one for the process, or the one a test passes.
 *
 * The return type declares the context entry it provides, which is what lets
 * `context.get(Repository)` type as non-optional downstream.
 */
export function loadRepository(
  repository: InvoiceRepository = defaultRepository(),
): Middleware<{ key: typeof Repository; property: 'repository'; value: InvoiceRepository }> {
  return (context, next) => {
    context.set(Repository, repository)
    return next()
  }
}
