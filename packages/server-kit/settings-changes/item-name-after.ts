import type { SettingsChange } from './settings-changes.server.ts'

/**
 * What an item of a list in Settings, such as a board or a section, was called once the save made at
 * `at` was done, so that the rows of its adding still go together after it is renamed. A later
 * change of its name says what it was before that change, and so does its end, recorded as the name
 * → `null`, without which no item may go.
 *
 * @param item.name Its name today; `undefined` once it is gone.
 * @param item.nameField The field its name is recorded under.
 * @param changes Newest first.
 */
export function itemNameAfter(
  item: { name: string | undefined; nameField: string },
  at: Temporal.Instant,
  changes: readonly Pick<SettingsChange, 'at' | 'field' | 'oldValue'>[],
): string {
  let next = changes.findLast(
    (change) => change.field === item.nameField && Temporal.Instant.compare(change.at, at) > 0,
  )
  return next?.oldValue ?? item.name ?? ''
}
