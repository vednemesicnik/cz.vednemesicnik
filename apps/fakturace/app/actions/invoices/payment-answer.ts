import { type PaymentMethod, parsePaymentMethod } from '../../domain/invoice.ts'
import { type Hellers, parseAmount } from '../../domain/public/money.ts'
import { readActDate } from './questions/act-date.ts'

export type PaymentAnswer = { amount: Hellers; method: PaymentMethod; on: Temporal.PlainDate }

/**
 * Reads a payment, or the field that is refused. `owed` is what _Celá částka_ means; the field for
 * another amount counts only when that is chosen.
 */
export function readPaymentAnswer(
  formData: FormData,
  owed: Hellers,
): PaymentAnswer | { field: string; message: string } {
  let date = readActDate(formData, { label: 'Datum platby', name: 'paidOn' })
  if ('field' in date) return date

  let amount =
    formData.get('amountChoice') === 'other'
      ? parseAmount(String(formData.get('amount') ?? ''))
      : owed
  if (!(amount > 0)) return { field: 'amount', message: 'Zadejte částku platby, například 4 500.' }

  return { amount, method: readPaymentMethod(formData), on: date.on }
}

export function readPaymentMethod(formData: FormData): PaymentMethod {
  return parsePaymentMethod(String(formData.get('paymentMethod') ?? '')) ?? 'bank'
}
