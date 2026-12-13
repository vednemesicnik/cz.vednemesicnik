import type { Counts } from './roll.ts'

/** One piece of the digits, in the order it is drawn. */
export type FigurePart =
  /** A digit, keyed by its place, so the units stay the units whatever stands before them. */
  | { digit: number; isHidden: boolean; key: string; kind: 'digit'; place: number }
  /**
   * What groups the digits, keyed by the place it follows and hidden with it. `isUsed` is false
   * where the locale leaves a number this short ungrouped.
   */
  | {
      isHidden: boolean
      isUsed: boolean
      key: string
      kind: 'separator'
      place: number
      text: string
    }
  /** The decimal point. */
  | { key: string; kind: 'decimal'; text: string }

export type Figure = {
  /** How many times each place fits into the number, its sign left out. */
  counts: Counts
  /** The decimal point and the places after it, as they read. */
  fraction: string
  /** What stands before the digits: a sign, a currency. */
  leading: string
  parts: FigurePart[]
  /** How many digits stand before the decimal point, the hidden ones left out. */
  places: number
  /** The number as it reads: `1 289 Kč`. */
  text: string
  /** What stands after the digits: a space, a currency. */
  trailing: string
  /** The places before the decimal point, as they read. */
  whole: string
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
  let leading = ''
  let trailing = ''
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
        isUsed: isGrouped,
        key: `separator:${place}`,
        kind: 'separator',
        place,
        text,
      })
    } else if (type === 'decimal') {
      parts.push({ key: 'decimal', kind: 'decimal', text })
    } else if (parts.length === 0) {
      leading += text
    } else {
      trailing += text
    }
  }

  return {
    counts,
    fraction: written(shown, ['decimal', 'fraction']),
    leading,
    parts,
    places,
    text: written(shown),
    trailing,
    whole: written(shown, ['integer', 'group']),
  }
}

function written(parts: Intl.NumberFormatPart[], types?: Intl.NumberFormatPartTypes[]): string {
  return parts
    .filter((part) => types === undefined || types.includes(part.type))
    .map((part) => part.value)
    .join('')
}

function countPlaces(parts: Intl.NumberFormatPart[]): number {
  return parts.reduce((sum, part) => (part.type === 'integer' ? sum + part.value.length : sum), 0)
}
