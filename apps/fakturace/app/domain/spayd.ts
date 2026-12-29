import { toCompactDate } from './dates.ts'
import { CURRENCY_CODE, type Hellers } from './public/money.ts'

/**
 * Builds the Short Payment Descriptor behind a Czech QR Platba — the string a
 * banking app reads to pre-fill account, amount and variable symbol.
 *
 * Ported from the Apps Script `build-spayd.gs`, including its character handling,
 * which is not cosmetic: SPAYD restricts the character set, and staying inside the
 * QR standard's alphanumeric set lets the encoder pack two characters into 11 bits.
 * That usually saves a QR version, which means larger printed modules and a code
 * that scans off paper more reliably.
 *
 * `*` separates fields and therefore can never appear inside a value.
 */

// SPAYD's own limits. Over-long values are truncated rather than rejected: a
// slightly shortened message beats an invoice with no QR payment on it.
const MAX_MESSAGE_LENGTH = 60
const MAX_RECIPIENT_NAME_LENGTH = 35

/** The bank matches payments on this, so it is digits only and at most ten of them. */
const MAX_VARIABLE_SYMBOL_LENGTH = 10

export type Payment = {
  /** Amount to pay. Must be positive. */
  amount: Hellers
  dueDate?: Temporal.PlainDate
  /** Supplier IBAN. Whitespace is stripped; must be non-empty. */
  iban: string
  message?: string
  recipientName?: string
  variableSymbol?: string
}

/**
 * Returns the SPAYD string for one payment, e.g.
 * `SPD*1.0*ACC:CZ6508000000000123456789*AM:5000.00*CC:CZK*X-VS:20260001*DT:20260810*MSG:FAKTURA 20260001`
 *
 * Throws when the IBAN or amount is missing. A QR code that silently pays nobody is
 * worse than no QR code at all, and validation refuses to get this far anyway.
 */
export function buildShortPaymentDescriptor(payment: Payment): string {
  let iban = sanitise(payment.iban).replace(/\s/g, '')
  if (iban === '') {
    throw new Error('QR kód nelze sestavit bez IBANu — vyplňte ho v Nastavení.')
  }
  if (!(payment.amount > 0)) {
    throw new Error(`QR kód nelze sestavit pro částku ${payment.amount}.`)
  }

  let fields = [`ACC:${iban}`, `AM:${(payment.amount / 100).toFixed(2)}`, `CC:${CURRENCY_CODE}`]

  if (payment.variableSymbol !== undefined) {
    let symbol = payment.variableSymbol.replace(/\D/g, '').slice(0, MAX_VARIABLE_SYMBOL_LENGTH)
    if (symbol !== '') fields.push(`X-VS:${symbol}`)
  }
  if (payment.dueDate !== undefined) {
    fields.push(`DT:${toCompactDate(payment.dueDate)}`)
  }
  if (payment.recipientName !== undefined) {
    fields.push(`RN:${sanitise(payment.recipientName).slice(0, MAX_RECIPIENT_NAME_LENGTH)}`)
  }
  if (payment.message !== undefined) {
    fields.push(`MSG:${sanitise(payment.message).slice(0, MAX_MESSAGE_LENGTH)}`)
  }

  return `SPD*1.0*${fields.join('*')}`
}

/**
 * Uppercases, strips diacritics, and drops every character outside the set SPAYD
 * and the QR alphanumeric mode share.
 *
 * NFD decomposition turns `ě`, `ř`, `ů` and friends into a plain letter plus a
 * combining mark, and `\p{Mn}` (Unicode nonspacing marks) is exactly that category —
 * a precise way to say what the Apps Script version spells as the codepoint range
 * `[̀-ͯ]`. Note `*` is absent from the allowed set on purpose: it is the
 * field separator.
 */
function sanitise(value: string): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toUpperCase()
    .replace(/[^0-9A-Z $%+\-./:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
