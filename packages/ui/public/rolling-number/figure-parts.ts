import type { Counts } from './roll.ts'

/** One piece of a formatted number, in the order it is drawn. */
export type FigurePart =
  /** A digit, keyed by its place, so the units stay the units whatever stands before them. */
  | { digit: number; isHidden: boolean; key: string; kind: 'digit'; place: number }
  /** What groups the digits, keyed by the place it follows and hidden with it. */
  | { isHidden: boolean; key: string; kind: 'separator'; place: number; text: string }
  /** The rest: a currency, a sign, a decimal point, a space. */
  | { key: string; kind: 'symbol'; text: string }

export type Figure = {
  /** How many times each place fits into the number, its sign left out. */
  counts: Counts
  parts: FigurePart[]
  /** How many digits stand before the decimal point, the hidden ones left out. */
  places: number
  /** The number as it reads: `1 289 Kč`. */
  text: string
}

/**
 * Takes a number apart as the locale writes it, with hidden leading zeros up to `reservedPlaces`
 * digits before the decimal point. A figure that gains or loses a digit then shows or hides one
 * that is already there, which a transition can follow.
 *
 * The digits are always 0 to 9, also where the locale has its own.
 */
export function figureParts(
  value: number,
  locale: string,
  format: Intl.NumberFormatOptions | undefined,
  reservedPlaces: number,
): Figure {
  let options: Intl.NumberFormatOptions = { ...format, numberingSystem: 'latn' }
  let shown = new Intl.NumberFormat(locale, options).formatToParts(value)
  let places = countPlaces(shown)
  /* Some locales group only from five digits (`1234`, `12.345` in Spanish), but always once the
     zeros are there. */
  let isGrouped = shown.some((part) => part.type === 'group')

  let padded = new Intl.NumberFormat(locale, {
    ...options,
    minimumIntegerDigits: Math.max(places, reservedPlaces, 1),
  }).formatToParts(value)

  let parts: FigurePart[] = []
  let place = countPlaces(padded)
  let counts = new Map<number, number>()
  let count = 0
  let seen = new Map<string, number>()
  for (let { type, value: text } of padded) {
    if (type === 'integer' || type === 'fraction') {
      for (let digit of text) {
        place -= 1
        count = count * 10 + Number(digit)
        counts.set(place, count)
        parts.push({
          digit: Number(digit),
          isHidden: place >= places,
          key: `digit:${place}`,
          kind: 'digit',
          place,
        })
      }
    } else if (type === 'group') {
      parts.push({
        isHidden: !isGrouped || place >= places,
        key: `separator:${place}`,
        kind: 'separator',
        place,
        text,
      })
    } else {
      let index = seen.get(type) ?? 0
      seen.set(type, index + 1)
      parts.push({ key: `${type}:${index}`, kind: 'symbol', text })
    }
  }

  return { counts, parts, places, text: shown.map((part) => part.value).join('') }
}

function countPlaces(parts: Intl.NumberFormatPart[]): number {
  return parts.reduce((sum, part) => (part.type === 'integer' ? sum + part.value.length : sum), 0)
}
