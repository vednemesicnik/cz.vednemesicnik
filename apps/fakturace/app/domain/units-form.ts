import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { MAX_UNIT_LENGTH, MAX_UNITS, normaliseUnit, readUnits } from './public/units.ts'

/** The field of each row of the list. */
export const UNIT_FIELD = 'unit'

/** Why a row was refused, by its place in the list. */
export type UnitErrors = Record<number, string>

export type UnitsResult = { errors: UnitErrors; ok: false } | { ok: true; units: string[] }

/** The rows of a submitted list, exactly as they were typed. */
export function readUnitRows(form: FormData): string[] {
  return form.getAll(UNIT_FIELD).map((value) => (typeof value === 'string' ? value : ''))
}

/**
 * The list to store, or what stands under the rows that hold it back.
 *
 * Blank rows, duplicates and stray spaces are cleaned rather than reported. What is reported is the
 * row that would be silently dropped and then missed: one too long to be a unit.
 */
export function checkUnitRows(rows: readonly string[]): UnitsResult {
  let typed = rows.map(normaliseUnit)
  let errors: UnitErrors = Object.fromEntries(
    typed.flatMap((unit, index) =>
      unit.length > MAX_UNIT_LENGTH
        ? [[index, tied`Zkratka může mít nejvýš ${MAX_UNIT_LENGTH} znaků.`]]
        : [],
    ),
  )
  let filled = typed.flatMap((unit, index) => (unit === '' ? [] : [index]))
  if (filled.length === 0) errors[0] = tied`Zadejte aspoň jednu jednotku.`
  let first = filled[MAX_UNITS]
  if (first !== undefined) {
    errors[first] ??= tied`Odeberte přebytečné jednotky, aby jich zůstalo nejvýš ${MAX_UNITS}.`
  }

  return Object.keys(errors).length > 0
    ? { errors, ok: false }
    : { ok: true, units: readUnits(typed) }
}
