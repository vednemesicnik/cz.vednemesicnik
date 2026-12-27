import type { OrderMove } from '@vednemesicnik/ui/public/order-marks.ts'
import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'

import { isRowId } from './row-id.server.ts'
import { formText } from './settings-change.server.ts'

/*
 * A list whose order somebody decides, one move at a time. Who may move what and where the order is
 * stored stay in each app.
 */

/** What a button does with an item: _Výš_ and _Níž_ move it one place on, _Na začátek_ to the first. */
export type Direction = 'down' | 'top' | 'up'

/** Where an item goes: as a button says, or to the place a drag ended at, counted from 0. */
export type MoveTarget = Direction | number

/** What a move's form sends: where to, and the ids of the list in the order the page showed. */
export type MoveRequest = { seen: string[]; to: MoveTarget }

/**
 * The move a form of `@vednemesicnik/ui/order-form` sent, or `null` when its fields are not a
 * target and a list of ids, which the action answers with 400.
 */
export function moveOf(context: { get(key: unknown): unknown }): MoveRequest | null {
  let to = targetOf(formText(context, 'to'), formText(context, 'direction'))
  let seen = formText(context, 'seen').split(',')
  return to !== null && seen.every(isRowId) ? { seen, to } : null
}

/** A drag fills `place`, which a press of a button leaves empty. */
function targetOf(place: string, direction: string): MoveTarget | null {
  if (place !== '') return /^\d{1,4}$/.test(place) ? Number(place) : null
  return isDirection(direction) ? direction : null
}

const DIRECTIONS: readonly unknown[] = ['down', 'top', 'up'] satisfies Direction[]

function isDirection(value: unknown): value is Direction {
  return DIRECTIONS.includes(value)
}

/**
 * A list's order after moving `id`: `null` when the order is no longer the one the person saw, so a
 * move made meanwhile is refused rather than applied to a list they did not see (log 0162). An
 * item stays within the list, so one at the end `to` leads to keeps its place.
 *
 * @param order The ids as they stand now.
 * @param seen The ids in the order the person's page showed them.
 * @returns The ids in their new order, or `null`.
 */
export function moveTo(
  order: readonly string[],
  seen: readonly string[],
  id: string,
  to: MoveTarget,
): string[] | null {
  let isAsSeen = order.length === seen.length && order.every((one, index) => one === seen[index])
  let from = order.indexOf(id)
  if (!isAsSeen || from === -1) return null

  let place = Math.min(Math.max(placeOf(to, from), 0), order.length - 1)
  return order.toSpliced(from, 1).toSpliced(place, 0, id)
}

function placeOf(to: MoveTarget, from: number): number {
  switch (to) {
    case 'down':
      return from + 1
    case 'top':
      return 0
    case 'up':
      return from - 1
    default:
      return to
  }
}

const MOVE_SESSION_KEY = 'orderMove'

/**
 * Back to the page being ordered after a move, done or refused, which `takeMove()` then tells it
 * of. After a button the address names no row: a page loaded anew would focus it and leave out the
 * `autofocus` of the pressed button.
 */
export function backToOrder(
  context: { get(key: unknown): unknown },
  options: {
    /** The id of the item's row. */
    anchor: string
    /** The page with its order mode. */
    href: string
    id: string
    /** The order was no longer the one the person saw. */
    isRefused: boolean
    move: MoveRequest
  },
): Response {
  let { anchor, href, id, isRefused, move } = options
  let { seen, to } = move
  /* A press at the end of the list it leads to is saved and moves nothing. */
  let isDone = !isRefused && moveTo(seen, seen, id, to)?.indexOf(id) !== seen.indexOf(id)
  let by = typeof to === 'number' ? ('drag' as const) : to
  let session = context.get(Session) as Session
  session.flash(MOVE_SESSION_KEY, { by, id, isDone } satisfies OrderMove)
  return redirect(by === 'drag' ? `${href}#${anchor}` : href, 303)
}

/** The move that led to this page, for `@vednemesicnik/ui/ordering-items`, once. */
export function takeMove(context: { get(key: unknown): unknown }): OrderMove | null {
  let session = context.get(Session) as Session
  let move: unknown = session.get(MOVE_SESSION_KEY)
  if (move === undefined) return null
  session.unset(MOVE_SESSION_KEY)
  return isMove(move) ? move : null
}

function isMove(value: unknown): value is OrderMove {
  if (typeof value !== 'object' || value === null) return false
  let { by, id, isDone } = value as Record<string, unknown>
  return (by === 'drag' || isDirection(by)) && typeof id === 'string' && typeof isDone === 'boolean'
}
