import { PAGE, PHONE, PHONE_PAGE } from './page-column.ts'
import { TOAST_ATTRIBUTE } from './public/toast-attributes.ts'

/** Set on `ToastSlot`, the place at the page's end where its toasts stand. */
export const TOAST_SLOT_ATTRIBUTE = 'data-toast-slot'

/** The toast stands 18 px above the window's bottom edge and from the page's edge (`11f`). */
export const TOAST_OFFSET = 18

/** On a phone, with no panel, 16 px from the window's edge (`11f`). */
export const PHONE_TOAST_INSET = 16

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
  [`&${HAS_TOAST}`]: {
    paddingBottom: `${TOAST_OFFSET}px`,
    [PHONE]: { paddingBottom: `${TOAST_OFFSET}px` },
  },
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
