import { parseIsoDate, today } from '../../domain/dates.ts'
import type { PaymentMethod } from '../../domain/invoice.ts'
import { parsePaymentMethod } from '../../domain/invoice.ts'
import type { Hellers } from '../../domain/public/money.ts'
import { parseAmount } from '../../domain/public/money.ts'

/**
 * What `7g`'s card answered, read the same way in both of its modes — or the control a refusal
 * stands under.
 *
 * `owed` is what *Celá částka* means. It is not read off the form, so a number left in the box
 * beside *Jiná částka* from a previous thought cannot win: the box counts only when that radio is
 * the one set.
 */
export function readPaymentAnswer(
  formData: FormData,
  owed: Hellers,
):
  | { amount: Hellers; method: PaymentMethod; on: Temporal.PlainDate }
  | { field: 'amount' | 'paidOn'; message: string } {
  // The question always sends a date, prefilled; a form posted without one means today.
  let submitted = String(formData.get('paidOn') ?? '')
  let on = submitted === '' ? today() : parseIsoDate(submitted)
  if (on === null) return { field: 'paidOn', message: 'Vyplňte datum úhrady ve tvaru dd.mm.rrrr.' }

  let amount =
    formData.get('amountChoice') === 'other'
      ? parseAmount(String(formData.get('amount') ?? ''))
      : owed
  if (!(amount > 0)) return { field: 'amount', message: 'Zadejte částku platby, například 4 500.' }

  let method = parsePaymentMethod(String(formData.get('paymentMethod') ?? '')) ?? 'bank'

  return { amount, method, on }
}
