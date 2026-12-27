/*
 * The two columns people order, and the address that opens the order mode of one:
 * `/boards/{key}?order=backlog` (`12a`).
 */

/** A column whose order somebody decides; the other two stand by time. */
export type OrderedColumn = 'backlog' | 'ready'

const ORDER_PARAMETER = 'order'

/** Whether the order of the column with this state is people's to decide. */
export function isOrderedColumn(state: string | null): state is OrderedColumn {
  return state === 'backlog' || state === 'ready'
}

/** The column an address asks to order, or `null` for none, or one ordered by time. */
export function askedOrder(parameters: URLSearchParams): OrderedColumn | null {
  let column = parameters.get(ORDER_PARAMETER)
  return isOrderedColumn(column) ? column : null
}

/** The query that names the column, of its order mode and of a move made there. */
export function orderSearch(column: OrderedColumn): string {
  return `?${new URLSearchParams({ [ORDER_PARAMETER]: column })}`
}

/** Whether a column with this many tasks has anything to order. */
export function hasOrder(taskCount: number): boolean {
  return taskCount > 1
}
