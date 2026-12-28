import type { Hellers, Rounding } from '../../../domain/public/money.ts'
import {
  formatAmountWithCurrency,
  formatDifference,
  roundTotal,
} from '../../../domain/public/money.ts'

/*
 * Beside the island rather than inside it: `remix/component-hmr` compares every non-component export
 * by identity across a swap, so a function standing next to the component is what stops that
 * component being swapped in place.
 */

/**
 * The figures under the table: what the lines come to, the step rounding takes, and what
 * is due.
 *
 * `due` is the number the document will carry — `roundTotal` over the sum of the lines is
 * the same expression that decides `invoice.total` when the draft is stored. The form is
 * not entitled to arithmetic of its own: a figure read before *Vystavit* and the figure
 * printed on the sheet afterwards are one claim about one amount.
 *
 * `step` is the difference between the two, which is the form's equivalent of the
 * document's `roundingAmount` — derived, never stored, because two ways of saying the
 * same thing are two ways to disagree.
 */
export function totalsBlock(
  items: Hellers,
  rounding: Rounding,
): { due: Hellers; items: Hellers; step: Hellers } {
  let due = roundTotal(items, rounding)
  return { due, items, step: due - items }
}

/** The rounding row's figure, with the sign that says which way it went. */
export function roundingStep(step: Hellers): string {
  return formatDifference(step, formatAmountWithCurrency)
}
