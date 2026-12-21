import { PAGE, PHONE, PHONE_PAGE } from './page-column.ts'
import { PAGE_CHANGE_FAILURE_ATTRIBUTE } from './page-change.ts'
import { TOAST_ATTRIBUTE } from './toast-attributes.ts'
import { TOAST_STACK_GAP } from './toast-stack.ts'

/** Set on `ToastSlot`, the place at the page's end where its toasts stand. */
export const TOAST_SLOT_ATTRIBUTE = 'data-toast-slot'

/** The toast stands 18 px above the window's bottom edge and from the page's edge (`11f`). */
export const TOAST_OFFSET = 18

/*
 * A toast in the slot, from the server or drawn by the browser, is what gives the page its room:
 * one that left or was closed stays in the page, hidden, so the room stays until the next load
 * (8oz79qvl).
 */
const HAS_TOAST = `:has(> [${TOAST_SLOT_ATTRIBUTE}] [${TOAST_ATTRIBUTE}])`

/**
 * The page column's room for a toast, spread into the same `css()` as `PAGE_COLUMN` so that the
 * two never rank by order: with a toast in its slot, the page's bottom padding moves above the
 * toast, which is its own spacer, and only the toast's offset from the window's edge stays
 * under it (`11f`, 8oz79qvl).
 */
export const TOAST_ROOM = {
  [`&${HAS_TOAST}`]: { paddingBottom: `${TOAST_OFFSET}px` },
} as const

/** The document while a toast stands in its slot, the root `toastScrollPadding` takes by default. */
export const TOAST_ROOT = `html:has([${TOAST_SLOT_ATTRIBUTE}] [${TOAST_ATTRIBUTE}])`

/**
 * The style sheet that lets focus scroll clear of a toast (WCAG 2.2, 2.4.11) while `root`
 * matches. `scroll-padding` cannot read the toast's height, so it takes `tallest`, the tallest
 * toast's room, which `11f` allows: more, never less.
 */
export function toastScrollPadding(tallest: number, root: string = TOAST_ROOT): string {
  return (
    `${root} { scroll-padding-bottom: ${tallest + TOAST_OFFSET + PAGE.bottom}px }` +
    ` ${PHONE} { ${root} { scroll-padding-bottom: ${tallest + TOAST_OFFSET + PHONE_PAGE.bottom}px } }`
  )
}

/**
 * The tallest toast of a failed page change, in px: a write's sentence on four lines beside its
 * action and the close button (`32c`), on a phone 320 px wide.
 */
export const TALLEST_FAILURE_TOAST = 103

/**
 * The style sheet for a page the server drew with a toast, whose tallest is `tallest`: while the
 * toast of a failed page change stands above it (`32e`), focus scrolls clear of the pair, whether
 * or not the server's is still in sight. More specific than the slot's own room, which the failure
 * alone takes.
 */
export function pairScrollPadding(tallest: number): string {
  return toastScrollPadding(
    tallest + TOAST_STACK_GAP + TALLEST_FAILURE_TOAST,
    `${TOAST_ROOT}:has([${PAGE_CHANGE_FAILURE_ATTRIBUTE}])`,
  )
}
