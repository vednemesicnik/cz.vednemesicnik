/* Where a card dragged over a board is, in the window's pixels. */

export type Box = Pick<DOMRect, 'bottom' | 'left' | 'right' | 'top'>

export type Point = { x: number; y: number }

export function isInside({ bottom, left, right, top }: Box, { x, y }: Point): boolean {
  return x >= left && x < right && y >= top && y < bottom
}

/**
 * The place a card lands at in a column: after every other card whose middle the pointer has passed.
 *
 * @param others The cards of the column without the dragged one, top to bottom.
 * @returns The place, counted from 0.
 */
export function landingPlace(
  others: readonly Pick<Box, 'bottom' | 'top'>[],
  pointerY: number,
): number {
  let place = others.findIndex(({ bottom, top }) => pointerY < (top + bottom) / 2)
  return place === -1 ? others.length : place
}

/* Between the card and the sentence that says why a column does not take it (`12d`). */
const REFUSAL_GAP = 6

/** The least the sentence keeps from the window's edges. */
const WINDOW_GAP = 8

/**
 * Where the refusal of a column stands: under the dragged card or, where the window ends, over it,
 * and always whole within the window's width.
 *
 * @param height The height of the sentence, as wide as the card.
 */
export function refusalPlace(
  card: Box,
  height: number,
  window: { height: number; width: number },
): { left: number; top: number } {
  let under = card.bottom + REFUSAL_GAP
  let isUnder = under + height + WINDOW_GAP <= window.height
  let most = window.width - (card.right - card.left) - WINDOW_GAP
  return {
    left: Math.max(WINDOW_GAP, Math.min(card.left, most)),
    top: isUnder ? under : card.top - REFUSAL_GAP - height,
  }
}
