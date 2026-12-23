import { TOAST_ROOT } from './toast-room.ts'

/**
 * Set on a block that is not a row of a `Table` but is to be shown whole around its focused
 * element, such as the phone's form of a row.
 */
export const MARKED_BLOCK_ATTRIBUTE = 'data-marked-block'

/**
 * Spread into the `css()` of a phone's marked block. Safari on iOS shrinks its address bar to a
 * label that floats over the lowest 46 px of the window, and the window's bottom edge, where a
 * block from further down comes to stand, reaches under it. A toast's room is taller than that, and
 * the two would add up.
 */
export const MARKED_BLOCK_ROOM = {
  scrollMarginBottom: '56px',
  [`${TOAST_ROOT} &`]: { scrollMarginBottom: 0 },
} as const

/** What the page marked for focus, outside a dialog, which keeps its own focus in sight. */
export const MARKED = '[autofocus]:not([data-dialog] *)'

/**
 * Brings a focused element into sight with its whole row or marked block, and leaves the window
 * where it is when that is in sight already.
 */
export function showWhole(focused: Element): void {
  let block = focused.closest(`[role="row"], [${MARKED_BLOCK_ATTRIBUTE}]`) ?? focused
  block.scrollIntoView({ block: 'nearest' })
}
