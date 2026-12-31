import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { parseIsoDate, today } from '../../../domain/dates.ts'

/** The day of an act, or why its field was refused. */
export type ActDate = { on: Temporal.PlainDate } | { field: string; message: string }

export type ActDateField = {
  /** What the day is called, as its field is. */
  label: string
  name: string
}

/** Reads the day an act happened on. It is never later than today. */
export function readActDate(formData: FormData, { label, name }: ActDateField): ActDate {
  let called = `${label[0]!.toLowerCase()}${label.slice(1)}`
  let on = parseIsoDate(String(formData.get(name) ?? ''))
  if (on === null) {
    return { field: name, message: tied`Vyplňte ${called}.` }
  }
  return Temporal.PlainDate.compare(on, today()) > 0
    ? { field: name, message: tied`Zadejte dnešní nebo dřívější ${called}.` }
    : { on }
}
