import * as schema from 'remix/data-schema'
import * as formSchema from 'remix/data-schema/form-data'

import { MAX_UNIT_LENGTH, MAX_UNITS, normaliseUnit, readUnits } from './public/units.ts'

/**
 * The Číselníky screen: reading it, validating it, and handing back a clean list.
 *
 * One unit per line rather than a row of inputs with add and remove buttons. A code
 * list is edited rarely and rewritten wholesale when it is — reordering three lines
 * in a textarea is one drag, and the same act across eight inputs is eight. It also
 * costs no JavaScript, which the row-per-input version cannot say.
 *
 * Same two-stage shape as the other forms here: `formSchema.object` extracts, a plain
 * function decides.
 */

const TEXT = schema.defaulted(schema.string(), '')

const codeListsFormSchema = formSchema.object({
  units: formSchema.field(TEXT, { name: 'units' }),
})

export type CodeListsFormValues = {
  /** Exactly as typed, one unit per line — handed straight back when a save fails. */
  units: string
}

export type CodeListsFormErrors = {
  units?: string
}

export type CodeListsValidationResult =
  | { errors: CodeListsFormErrors; ok: false }
  | { ok: true; units: string[] }

export function readCodeListsForm(source: FormData | URLSearchParams): CodeListsFormValues {
  return { units: schema.parse(codeListsFormSchema, source).units }
}

/** The stored list as the textarea shows it. */
export function toCodeListsFormValues(units: string[]): CodeListsFormValues {
  return { units: units.join('\n') }
}

/**
 * Turns the textarea into a list, or into the one message that says why not.
 *
 * Blank lines, duplicates and stray spaces are cleaned rather than reported —
 * nobody needs to be told that an empty line is empty. What does get reported is
 * the entry that would be silently dropped and then missed: something too long to
 * be a unit.
 */
export function validateCodeListsForm(values: CodeListsFormValues): CodeListsValidationResult {
  let lines = values.units.split('\n').map(normaliseUnit)
  let tooLong = lines.find((line) => line.length > MAX_UNIT_LENGTH)

  if (tooLong !== undefined) {
    return {
      errors: {
        units: `„${tooLong}“ je na jednotku moc dlouhé — nejvýš ${MAX_UNIT_LENGTH} znaků. Popis patří do položky, ne sem.`,
      },
      ok: false,
    }
  }

  let units = readUnits(lines)

  if (units.length === 0) {
    return {
      errors: { units: 'Zadejte aspoň jednu jednotku — položka faktury se bez ní nevypíše.' },
      ok: false,
    }
  }

  if (lines.filter((line) => line !== '').length > MAX_UNITS) {
    return {
      errors: { units: `Jednotek může být nejvýš ${MAX_UNITS}. Delší seznam už není nabídka.` },
      ok: false,
    }
  }

  return { ok: true, units }
}
