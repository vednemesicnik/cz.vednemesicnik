import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { DropPlace } from '../../data/task-moves.server.ts'
import { SEEN_FIELD, TO_FIELD } from './public/task-form-fields.ts'

/**
 * The place a card was dropped at, from the form of the move or the address of its question
 * (`14e`): `undefined` for a move that names none, as a button does, and `null` for one that names
 * it badly, which the action answers with 400. An empty column has no `seen`.
 */
export function readDropPlace(fields: FormData | URLSearchParams): DropPlace | null | undefined {
  let to = String(fields.get(TO_FIELD) ?? '')
  if (to === '') return undefined
  let written = String(fields.get(SEEN_FIELD) ?? '')
  let seen = written === '' ? [] : written.split(',')
  return /^\d{1,4}$/.test(to) && seen.every(isRowId) ? { seen, to: Number(to) } : null
}
