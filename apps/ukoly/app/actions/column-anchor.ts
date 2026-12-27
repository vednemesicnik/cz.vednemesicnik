import type { ColumnState } from '../domain/board-columns.ts'

/** The id of a column of the board, which _Ukončit řazení_ leads back to. */
export function columnAnchor(state: ColumnState): string {
  return `column-${state}`
}
