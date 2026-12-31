import { redirect } from 'remix/response/redirect'

import type { Invoice } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { hrefFrom } from '../../ui/asked-from.ts'

/** POST-redirect-GET, so a reload never re-submits and the back button behaves. */
export function toDetail(invoice: Invoice): Response {
  return redirect(routes.invoices.detail.href({ id: invoice.id }), 303)
}

/**
 * Where `Náhled` lands: the saved document's own preview.
 *
 * `Doklad 6d` — the screen shows a stored doklad and nothing else, which is what gives
 * it an address at all. The redirect is the whole of that guarantee: the sheet is drawn
 * by the GET below, from the row the save just wrote.
 */
export function toPreview(invoice: Invoice): Response {
  return redirect(routes.invoices.preview.href({ id: invoice.id }), 303)
}

/** The question of issuing, over the form that has just saved the draft. */
export function toIssueQuestion(invoice: Invoice): Response {
  let askHref = routes.invoices.askIssue.href({ id: invoice.id })
  return redirect(hrefFrom(askHref, { page: 'edit' }), 303)
}
