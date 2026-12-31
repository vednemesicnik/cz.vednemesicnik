import { redirect } from 'remix/response/redirect'

import type { Invoice } from '../../domain/invoice.ts'
import { routes } from '../../routes.ts'
import { questionReturn } from '../../ui/question-return.ts'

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

/**
 * Where an act performed from a row lands: the screen it was performed on.
 *
 * One panel and six dialogs are drawn on three screens and post to one address each, so the
 * address has to be told which — otherwise a payment written in the table carries the reader
 * off to the doklad, which is the one thing `3g` (20 Seznam faktur - akce v seznamu) exists in order not to
 * do. `fallback` is the answer when nothing says otherwise, and it is the doklad for
 * everything except the act that deletes the doklad.
 *
 * The value travelled through the browser, so it is not a redirect target until
 * `questionReturn()` has checked it.
 */
export function backFrom(
  from: FormDataEntryValue | null,
  invoice: Invoice,
  base: string,
  fallback?: string,
): Response {
  let target = questionReturn(from, base)
  if (target !== null) return redirect(target, 303)
  return fallback === undefined ? toDetail(invoice) : redirect(fallback, 303)
}
