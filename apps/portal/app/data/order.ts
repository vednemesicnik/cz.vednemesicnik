/** Which way _Výš_ or _Níž_ moves an item: toward the start of the list or its end. */
export type Direction = 'down' | 'up'

/**
 * A list's order after moving `id` one place, for the links of a section (`15c`) and the
 * sections in Settings (`20a`): `null` when the order is no longer the one the person saw, so a
 * move made meanwhile is refused rather than applied to a list they did not see (log 0162).
 * At the end it leads to, the item stays where it is.
 *
 * @param order The ids as they stand now.
 * @param seen The ids in the order the person's page showed them.
 * @returns The ids in their new order, or `null`.
 */
export function moveOneStep(
  order: readonly string[],
  seen: readonly string[],
  id: string,
  direction: Direction,
): string[] | null {
  let isAsSeen = order.length === seen.length && order.every((one, index) => one === seen[index])
  let from = order.indexOf(id)
  if (!isAsSeen || from === -1) return null

  let moved = [...order]
  let to = direction === 'up' ? from - 1 : from + 1
  if (to < 0 || to >= moved.length) return moved
  moved[from] = moved[to]!
  moved[to] = id
  return moved
}
