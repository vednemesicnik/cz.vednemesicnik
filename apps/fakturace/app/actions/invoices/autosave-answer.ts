import type { InvoiceId } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'

/**
 * What an autosave answers with: where the form posts from now on, and when the write landed.
 *
 * The address matters on a **new** invoice, whose first autosave creates the koncept — from then
 * on the form has an id and every later write, the buttons included, belongs to that row. Sending
 * it back is what keeps a second koncept from being created by the next press.
 *
 * The time comes from the write rather than from the record, because a koncept changes silently
 * and carries no *changed at* to read (`applyEdit`). The head draws it in the reader's own clock.
 */
export function saved(id: InvoiceId): Response {
  return Response.json(
    { action: routes.invoices.update.href({ id }), savedAt: Temporal.Now.instant().toString() },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
