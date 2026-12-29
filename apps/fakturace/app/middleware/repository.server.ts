import { createContextKey, type Middleware } from 'remix/router'

import type { InvoiceRepository } from '../data/invoice-repository.ts'

/**
 * Read with `context.get(Repository)`, or the `context.repository` shorthand. No default value:
 * reading it before `loadRepository()` has run fails loudly.
 */
export const Repository = createContextKey<InvoiceRepository>()

/**
 * Puts the invoice store on the request context.
 *
 * The return type declares the context entry it provides, which is what lets
 * `context.get(Repository)` type as non-optional downstream.
 */
export function loadRepository(
  repository: InvoiceRepository,
): Middleware<{ key: typeof Repository; property: 'repository'; value: InvoiceRepository }> {
  return (context, next) => {
    context.set(Repository, repository)
    return next()
  }
}
