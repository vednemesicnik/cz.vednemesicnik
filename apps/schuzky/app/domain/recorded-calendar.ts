/** A calendar as a change of Settings keeps it: two of them may have one name, never one ID. */
export type RecordedCalendar = { id: string; name: string }

/** The calendar as `settings_changes` holds it. */
export function recordedCalendar({ id, name }: RecordedCalendar): string {
  return JSON.stringify({ id, name })
}

export function readRecordedCalendar(value: string): RecordedCalendar {
  let { id, name } = JSON.parse(value) as RecordedCalendar
  return { id, name }
}
