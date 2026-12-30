/*
 * The fields of Settings whose changes are recorded, as `settings_changes.field` names them: the
 * name and the group of each board, and the administrators. A board is named by its row's ID, since
 * its key is free for another board once it is deleted.
 */

/** The field an administrator added or removed is recorded under. */
export const ADMINISTRATOR_FIELD = 'administrator'

const NAME_SUFFIX = '-name'
const GROUP_SUFFIX = '-group'

/** What a recorded field is about. */
export type RecordedField =
  | { boardId: string; kind: 'board-group' }
  | { boardId: string; kind: 'board-name' }
  | { kind: 'administrator' }

/** The field of a board's name, which holds nothing before the board is added and once it is closed. */
export function boardNameField(boardId: string): string {
  return `${boardId}${NAME_SUFFIX}`
}

export function boardGroupField(boardId: string): string {
  return `${boardId}${GROUP_SUFFIX}`
}

/** Reads a recorded field back; `null` for one the app does not write. */
export function recordedField(field: string): RecordedField | null {
  if (field === ADMINISTRATOR_FIELD) return { kind: 'administrator' }
  if (field.endsWith(NAME_SUFFIX)) {
    return { boardId: field.slice(0, -NAME_SUFFIX.length), kind: 'board-name' }
  }
  if (field.endsWith(GROUP_SUFFIX)) {
    return { boardId: field.slice(0, -GROUP_SUFFIX.length), kind: 'board-group' }
  }
  return null
}
