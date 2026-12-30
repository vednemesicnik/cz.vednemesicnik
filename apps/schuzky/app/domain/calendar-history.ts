import { readRecordedCalendar, type RecordedCalendar } from './recorded-calendar.ts'

/** A calendar as the record of Settings shows it: by its name, and by its ID where that is not enough. */
export type ShownCalendar = RecordedCalendar & {
  /** Another calendar in the record had the same name at some time, so a name does not tell which. */
  hasNamesake: boolean
}

export type CalendarChange = {
  former: ShownCalendar | null
  /** What Google called the picked calendar later; `null` while it kept its name. */
  laterName: string | null
  picked: ShownCalendar
}

type RecordedChange = { id: string; newValue: string | null; oldValue: string | null }

/** The names the record has of each calendar, by its ID. */
function namesById(calendars: readonly RecordedCalendar[]): Map<string, Set<string>> {
  let names = new Map<string, Set<string>>()
  for (let { id, name } of calendars) names.set(id, (names.get(id) ?? new Set()).add(name))
  return names
}

function withNamesakes(names: Map<string, Set<string>>): Set<string> {
  let shared = [...names].filter(([id, own]) =>
    [...names].some(
      ([otherId, other]) => otherId !== id && [...own].some((name) => other.has(name)),
    ),
  )
  return new Set(shared.map(([id]) => id))
}

/**
 * The changes of the association's calendar as the page says them, by the ID of their row. A calendar
 * renamed in Google is no change of Settings; its later name is known from the next change, which
 * left it under that name, and of the last one picked from Settings.
 *
 * @param changes Those of the calendar alone, newest first.
 * @param current The calendar as Settings have it now.
 */
export function calendarHistory(
  changes: readonly RecordedChange[],
  current: RecordedCalendar | null,
): Map<string, CalendarChange> {
  let read = changes.map(({ id, newValue, oldValue }) => ({
    former: oldValue === null ? null : readRecordedCalendar(oldValue),
    id,
    /* A picked calendar is never taken off, only replaced. */
    picked: readRecordedCalendar(newValue!),
  }))
  let namesakes = withNamesakes(
    namesById(
      read.flatMap(({ former, picked }) => (former === null ? [picked] : [former, picked])),
    ),
  )
  let shown = (calendar: RecordedCalendar) => ({
    ...calendar,
    hasNamesake: namesakes.has(calendar.id),
  })

  return new Map(
    read.map(({ former, id, picked }, index) => {
      let later = index === 0 ? current : read[index - 1]!.former
      let laterName =
        later === null || later.id !== picked.id || later.name === picked.name ? null : later.name
      return [
        id,
        {
          former: former === null ? null : shown(former),
          laterName,
          picked: shown(picked),
        },
      ]
    }),
  )
}
