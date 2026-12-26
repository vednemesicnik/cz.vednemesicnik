/** The pages of a list that is read whole: which one it shows, and where an item stands in it. */

export type ListPage<Item> = {
  /** The page shown, the last one where the page asked for is gone. */
  page: number
  /** How many pages the list has, one at least. */
  pages: number
  shown: Item[]
}

/** An item of a list and the page it stands on. */
export type ListPlace = { id: string; page: number }

/**
 * @param listed Everything the list holds, in its order.
 * @param asked The page asked for, from 1.
 * @param size How many items a page shows, one at least.
 */
export function listPage<Item>(
  listed: readonly Item[],
  asked: number,
  size: number,
): ListPage<Item> {
  let pages = Math.max(1, Math.ceil(listed.length / size))
  let page = Math.min(asked, pages)
  return { page, pages, shown: listed.slice((page - 1) * size, page * size) }
}

function placeAt(listed: readonly { id: string }[], index: number, size: number): ListPlace | null {
  let item = listed[index]
  return item === undefined ? null : { id: item.id, page: Math.floor(index / size) + 1 }
}

/** Where the item stands in `listed`, or `null` when it is not there. */
export function placeOf(
  listed: readonly { id: string }[],
  id: string,
  size: number,
): ListPlace | null {
  return placeAt(
    listed,
    listed.findIndex((item) => item.id === id),
    size,
  )
}

/**
 * What took the place of an item that left `listed`: the first one that stands after it, the last
 * one of all when it stood at the end, `null` when nothing is left.
 *
 * @param isAfter Whether an item stands behind the place of the one that left.
 */
export function placeOfSuccessor<Item extends { id: string }>(
  listed: readonly Item[],
  isAfter: (item: Item) => boolean,
  size: number,
): ListPlace | null {
  let next = listed.findIndex(isAfter)
  return placeAt(listed, next === -1 ? listed.length - 1 : next, size)
}
