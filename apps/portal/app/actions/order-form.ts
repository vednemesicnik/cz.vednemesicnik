import type { Direction } from '../data/order.ts'
import { formText, rowIdParam } from './settings/change-steps.ts'

/** What a _Výš_ or _Níž_ form sends: which way, and the ids of the list in the order the page showed. */
export type MoveRequest = { direction: Direction; seen: string[] }

/** The ids a move's form says the person saw, in their order, or `null` for anything else. */
function seenOrder(value: string): string[] | null {
  let ids = value.split(',').map((part) => rowIdParam(part))
  return ids.every((id) => id !== null) ? (ids as string[]) : null
}

/**
 * The move a form of `OrderForm` sent, for a link (`15c`) or a section (`20a`), or `null` when
 * its fields are not a direction and a list of ids, which the action answers with 400.
 */
export function moveOf(context: { get(key: unknown): unknown }): MoveRequest | null {
  let direction = formText(context, 'direction')
  let seen = seenOrder(formText(context, 'seen'))
  if ((direction !== 'up' && direction !== 'down') || seen === null) return null
  return { direction, seen }
}
