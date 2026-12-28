import { createContextKey, type Middleware } from 'remix/router'

import { createInvoicePdf } from '../gas/environment.server.ts'
import type { InvoicePdf } from '../gas/invoice-pdf.server.ts'

/**
 * Read with `context.get(Documents)`, or the `context.documents` shorthand.
 *
 * No default value, for the reason `Repository` has none: reading it before
 * `loadDocuments()` has run should fail loudly rather than hand back a second
 * primitive nobody configured.
 */
export const Documents = createContextKey<InvoicePdf>()

let shared: InvoicePdf | null = null

/**
 * The one PDF service the process files through, built on first use.
 *
 * Exported for the same reason `defaultRepository` is: the recurrence scheduler
 * issues invoices with no request in sight, and `7a` puts the render inside issuing —
 * so a scheduler that could not reach this would leave every standing-order invoice
 * without the document it promises.
 *
 * Memoised rather than module-level so that importing this file does not build a
 * primitive as a side effect. `loadDocuments()` is called while the router is being
 * built, which is what keeps `createInvoicePdf`'s promise that a production process
 * missing `GAS_INVOICE_PDF_URL` dies at boot rather than at the first invoice.
 */
export function defaultInvoicePdf(): InvoicePdf {
  shared ??= createInvoicePdf()
  return shared
}

/**
 * Puts the PDF service on the request context.
 *
 * One instance per process, not per request: it holds a URL and a secret and nothing
 * that belongs to a person. Passing an explicit one is how a test gets a stand-in.
 */
export function loadDocuments(
  pdf: InvoicePdf = defaultInvoicePdf(),
): Middleware<{ key: typeof Documents; property: 'documents'; value: InvoicePdf }> {
  return (context, next) => {
    context.set(Documents, pdf)
    return next()
  }
}
