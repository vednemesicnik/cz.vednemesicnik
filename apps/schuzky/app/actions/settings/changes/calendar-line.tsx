import type { Handle } from 'remix/component'

import { readRecordedCalendar } from '../../../domain/recorded-calendar.ts'

export type CalendarLineProps = { newValue: string | null; oldValue: string | null }

/** Which calendar the meetings go to since a change, and which they went to before. */
export function CalendarLine(handle: Handle<CalendarLineProps>) {
  return () => {
    let { newValue, oldValue } = handle.props
    let picked = readRecordedCalendar(newValue ?? '').name
    if (oldValue === null) return `Vybrán kalendář: ${picked}`
    return `Vybrán jiný kalendář: ${readRecordedCalendar(oldValue).name} → ${picked}`
  }
}
