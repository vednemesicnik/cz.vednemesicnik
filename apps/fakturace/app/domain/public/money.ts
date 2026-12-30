/**
 * Money handling for invoices.
 *
 * Amounts are integer **hellers**, never floating-point crowns. The Apps Script
 * version carries crowns as JS numbers and defends itself with
 * `Math.round((value + Number.EPSILON) * 100) / 100` at every step; integers make
 * that whole class of defect impossible instead of merely unlikely.
 *
 * The rounding rule it does get right is kept: a line total is rounded before
 * anything is summed, so the printed lines always add up to the printed total.
 *
 * Formatting is `Intl`, not hand-rolled. Note that cs-CZ groups thousands with
 * U+00A0 NO-BREAK SPACE, so "1 234,50" will not wrap on its own — unlike the plain
 * space the Apps Script version emits, which needed a `white-space: nowrap` rule to
 * stay readable.
 */

/** An amount in hellers. 1 CZK = 100 hellers. */
export type Hellers = number

/**
 * The only currency this app issues in. Deliberately a constant rather than a
 * setting: adding a second currency touches VAT, the QR payment and the printed
 * template, and pretending otherwise with a dropdown would be a lie.
 */
export const CURRENCY_CODE = 'CZK'

// Constructing an Intl formatter is expensive; these are shared for the process.
const AMOUNT_FORMAT = new Intl.NumberFormat('cs-CZ', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
})

const CURRENCY_FORMAT = new Intl.NumberFormat('cs-CZ', {
  currency: 'CZK',
  style: 'currency',
})

const QUANTITY_FORMAT = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 3 })

/**
 * Parses a decimal a person typed. Accepts both `1234.50` and `1 234,50`, which is
 * what the Apps Script form accepts today: all whitespace is dropped and the first
 * comma becomes the decimal point.
 *
 * Returns 0 for anything unparseable rather than throwing — this is also the live
 * preview path, where a half-typed number must not blow up the page. Validation
 * rejects empty and non-positive values separately, with a message.
 */
export function parseDecimal(value: string): number {
  let normalised = String(value ?? '')
    .replace(/\s/g, '')
    .replace(',', '.')
  let parsed = Number(normalised)
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * What a number can look like *while it is being typed*: an optional sign, digits,
 * at most one separator, digits. Deliberately looser than {@link AMOUNT_PATTERN},
 * which describes a finished amount.
 */
const BEING_TYPED_PATTERN = /^[+-]?\d*\.?\d*$/

/**
 * Whether the text could still become a number — the question a form field asks,
 * which is not the one the parsers answer.
 *
 * `parseDecimal` and `parseAmount` return 0 for both "nothing typed yet" and
 * "this will never be a number", because the preview has to show something either
 * way. A field marking itself invalid has to tell those apart, or every empty row
 * would be red before it was touched.
 *
 * Half-typed input counts as fine: "1," is what "1,50" looks like one keystroke
 * earlier, and a field that flashes red mid-word is worse than one that never
 * complains. Only text a number can never grow out of is rejected — "500 Kč" is
 * the one people actually type, and it is the reason the total sits at 0,00 Kč
 * with nothing on screen explaining why.
 *
 * Empty is not this function's business: whether a blank field is allowed is a
 * validation rule, and `validateInvoiceForm` already has an opinion with a message.
 */
export function readsAsNumber(value: string): boolean {
  let normalised = String(value ?? '')
    .replace(/\s/g, '')
    .replace(',', '.')

  return BEING_TYPED_PATTERN.test(normalised)
}

const AMOUNT_PATTERN = /^([+-]?)(\d*)(?:\.(\d+))?$/

/**
 * Parses a typed amount into hellers. Same lenient input rules as
 * {@link parseDecimal}: whitespace dropped, comma or dot as the decimal point,
 * 0 for anything unparseable.
 *
 * Deliberately **not** `Math.round(parseDecimal(value) * 100)`. That route goes
 * through a binary float, and `Number('1.005') * 100` is `100.49999999999999`,
 * which rounds down to 1,00 Kč — the exact drift this module exists to avoid,
 * reintroduced at the front door. Reading the digits out of the string instead
 * keeps the conversion exact.
 */
export function parseAmount(value: string): Hellers {
  let normalised = String(value ?? '')
    .replace(/\s/g, '')
    .replace(',', '.')

  let match = AMOUNT_PATTERN.exec(normalised)
  if (match === null) return 0

  let [, sign, whole = '', fraction = ''] = match
  if (whole === '' && fraction === '') return 0

  let hellers = Number(whole || '0') * 100 + Number(fraction.slice(0, 2).padEnd(2, '0'))

  // Half-up on the third decimal, matching how people expect money to round.
  if (fraction.length > 2 && Number(fraction[2]) >= 5) hellers += 1

  return sign === '-' ? -hellers : hellers
}

/**
 * One line's total: quantity × unit price, rounded to whole hellers.
 *
 * Rounding happens here, once, so that summing the lines can be exact integer
 * addition. Rounding again anywhere downstream would reintroduce the drift the
 * integer model exists to prevent.
 */
export function lineTotal(quantity: number, unitPrice: Hellers): Hellers {
  return Math.round(quantity * unitPrice)
}

/**
 * How the amount due is rounded off against the sum of the lines.
 *
 * An accounting decision, not a formatting one, and the difference is the whole reason it
 * is stored: rounding to whole crowns puts a *Zaokrouhlení +0,40 Kč* line on the document,
 * and the customer pays, and the QR code asks for, the rounded figure. `Intl` can hide the
 * forty hellers but cannot hand them back, and they have to be printed.
 *
 * Three because that is what a Czech invoice does. Whole crowns is the common one — cash
 * has had no smaller coin since 2008.
 */
export type Rounding = 'crowns' | 'none' | 'tenths'

/** How many hellers the amount due is a multiple of, under each rule. */
const ROUNDING_STEP: Record<Rounding, Hellers> = {
  crowns: 100,
  none: 1,
  tenths: 10,
}

/**
 * The amount actually due, once the sum of the lines is rounded off.
 *
 * To the nearest step, not up: an invoice is not a place to collect half a crown from
 * everybody. `Math.round` takes .5 upwards, which is the arithmetic every Czech accountant
 * expects and what "matematické zaokrouhlení" means on an invoice.
 */
const ROUNDING_LABELS: Record<Rounding, string> = {
  crowns: 'Na celé koruny',
  none: 'Nezaokrouhlovat',
  tenths: 'Na desetihaléře',
}

export function roundingLabel(rounding: Rounding): string {
  return ROUNDING_LABELS[rounding]
}

const ROUNDINGS: Rounding[] = ['crowns', 'tenths', 'none']

/** Read back rather than trusted, like every other stored choice in this app. */
export function readRounding(value: string): Rounding {
  return ROUNDINGS.find((rounding) => rounding === value) ?? 'none'
}

export function roundTotal(amount: Hellers, rounding: Rounding): Hellers {
  let step = ROUNDING_STEP[rounding]
  return Math.round(amount / step) * step
}

/** "1 234,50" — no currency. Use where the unit is already in a column header. */
export function formatAmount(amount: Hellers): string {
  return AMOUNT_FORMAT.format(amount / 100)
}

/**
 * "1 234,50 Kč" — every amount the app prints with its currency, the overview included.
 *
 * `03 Základ a vstupy` → *Čísla a peníze*: *„Haléře vždy"*, since 17 Sep 2026. An overview that rounds
 * shows a figure no document carries, and every place that prints an amount is one where somebody
 * compares it with another.
 */
export function formatAmountWithCurrency(amount: Hellers): string {
  return CURRENCY_FORMAT.format(amount / 100)
}

/**
 * A figure that may stand below zero — "−45 000,00". The mark is U+2212 rather than the hyphen
 * `Intl` writes for `cs-CZ`, which is a different character and sets narrow beside figures. It
 * sits tight against the digits: it is the sign of the number, not an operation on it
 * (`27 Doklad - mezní stavy` 9d case 7).
 */
export function formatSigned(amount: Hellers, format: (amount: Hellers) => string): string {
  return amount < 0 ? `−${format(-amount)}` : format(amount)
}

/**
 * A difference, which says which way it went — "+600,00 Kč", "−0,44 Kč". A difference of
 * nothing carries no mark: `+0,00` claims a direction there is none of.
 */
export function formatDifference(amount: Hellers, format: (amount: Hellers) => string): string {
  return amount > 0 ? `+${format(amount)}` : formatSigned(amount, format)
}

/** A quantity as a field holds it, with every decimal it has, so that saving the form changes none. */
export function quantityForField(quantity: number): string {
  return String(quantity).replace('.', ',')
}

/** Whole quantities print without decimals ("2", not "2,00"); fractions keep up to three. */
export function formatQuantity(quantity: number): string {
  return QUANTITY_FORMAT.format(quantity)
}
