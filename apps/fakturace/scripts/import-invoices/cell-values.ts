import type { Hellers } from '../../app/domain/public/money.ts'

/*
 * What a cell of the spreadsheet says, `null` when it cannot be told for certain. An export writes a
 * cell the way its format shows it, so a value may come out in more than one form, and a form that
 * reads two ways is refused rather than guessed.
 */

const CZECH_DAY = /^(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})(?: \d{1,2}:\d{2}(?::\d{2})?)?$/
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?$/

/** Every kind of space a Czech number is grouped with, the narrow and the unbreakable among them. */
const SPACES = /\s/gu
const AMOUNT = /^(\d+)(?:[.,](\d{1,2}))?(?:Kč)?$/
const QUANTITY = /^\d+(?:[.,]\d{1,3})?$/

/**
 * A day as `5. 8. 2026` or `2026-08-05`, with or without a time after it. Slashes are refused:
 * `5/8/2026` is one day in a Czech spreadsheet and another in an American one.
 */
export function readDay(text: string): Temporal.PlainDate | null {
  let normalised = text.replace(SPACES, ' ')
  let czech = CZECH_DAY.exec(normalised)
  let iso = ISO_DAY.exec(normalised)
  let [day, month, year] =
    czech !== null ? czech.slice(1, 4) : iso !== null ? iso.slice(1, 4).toReversed() : []
  if (day === undefined || month === undefined || year === undefined) return null

  try {
    return Temporal.PlainDate.from(
      { day: Number(day), month: Number(month), year: Number(year) },
      { overflow: 'reject' },
    )
  } catch {
    return null
  }
}

/**
 * An amount in crowns, `1 234,50` or `1234.5`, with or without the currency. Three digits after a
 * point or a comma are refused, since they may be thousands.
 */
export function readAmount(text: string): Hellers | null {
  let match = AMOUNT.exec(text.replace(SPACES, ''))
  if (match === null) return null
  let [, crowns = '', hellers = ''] = match
  return Number(crowns) * 100 + Number(hellers.padEnd(2, '0'))
}

/** A quantity, `2` or `1,5`. */
export function readQuantity(text: string): number | null {
  let normalised = text.replace(SPACES, '')
  return QUANTITY.test(normalised) ? Number(normalised.replace(',', '.')) : null
}
