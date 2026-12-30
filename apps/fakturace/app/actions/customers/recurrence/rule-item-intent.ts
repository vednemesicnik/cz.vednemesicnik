import { isRecurrenceMark } from '../../../domain/public/recurrence-marks.ts'
import { startingUnit } from '../../../domain/public/units.ts'
import {
  createEmptyRecurrenceItem,
  type RecurrenceFormValues,
} from '../../../domain/recurrence-form.ts'

/**
 * What a button among the items does to the form on a page without a script, or null when the press
 * was the save: `add-item`, `remove-item:2` and `mark:0:mesic`, with the place of the item.
 */
export function applyItemIntent(
  intent: string,
  values: RecurrenceFormValues,
  units: readonly string[],
): RecurrenceFormValues | null {
  let [act, place, mark = ''] = intent.split(':')
  let index = Number(place)

  if (act === 'add-item') {
    return {
      ...values,
      items: [...values.items, createEmptyRecurrenceItem(startingUnit(units))],
    }
  }
  if (act === 'remove-item') {
    return values.items.length === 1
      ? values
      : { ...values, items: values.items.filter((_, position) => position !== index) }
  }
  if (act === 'mark') {
    return isRecurrenceMark(mark)
      ? {
          ...values,
          items: values.items.map((item, position) =>
            position === index ? { ...item, description: `${item.description}{${mark}}` } : item,
          ),
        }
      : values
  }
  return null
}
