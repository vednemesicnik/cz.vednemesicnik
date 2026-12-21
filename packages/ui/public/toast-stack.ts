import { css } from 'remix/component'

import { TOAST_ATTRIBUTE, TOAST_CLOSE_ATTRIBUTE } from './toast-attributes.ts'

/**
 * Set on the column that holds every toast of the page (`ToastStack`), so that the browser's
 * toasts find the server's beside them (`32e`).
 */
export const TOAST_STACK_ATTRIBUTE = 'data-toast-stack'

/** Between two toasts of the column, in px. */
export const TOAST_STACK_GAP = 8

/**
 * The design system's `.vdm-toast-stack` (63d280th), the look of `ToastStack` and of its two
 * regions: a column with 8 px between toasts, which lets taps through to the page. A child with no
 * toast in sight (an empty region, a wrapper whose toast is `hidden`) takes the gap back, so it
 * adds no room.
 */
export const toastStackStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: `${TOAST_STACK_GAP}px`,
  pointerEvents: 'none',

  [`& > :not([${TOAST_ATTRIBUTE}]):not(:has([${TOAST_ATTRIBUTE}]:not([hidden])))`]: {
    marginBlockStart: `-${TOAST_STACK_GAP}px`,
  },
})

/**
 * The close button of another toast in the same column that is in sight, where keyboard focus
 * goes when one of two toasts is closed (`32e`); `null` when there is none, and the element before
 * the closed toast takes it (`11g`).
 */
export function otherToastClose(toast: Element): HTMLElement | null {
  let stack = toast.closest(`[${TOAST_STACK_ATTRIBUTE}]`)
  if (stack === null) return null
  for (let other of stack.querySelectorAll<HTMLElement>(`[${TOAST_ATTRIBUTE}]`)) {
    if (other === toast || !other.checkVisibility({ visibilityProperty: true })) continue
    let close = other.querySelector<HTMLElement>(`[${TOAST_CLOSE_ATTRIBUTE}]`)
    if (close !== null) return close
  }
  return null
}

/**
 * When the toast of a failed page change comes and none of the server's toasts is in sight, the
 * gone ones (left after five seconds, or closed) give it their room: they are `hidden`, so the new
 * toast stands where every toast stands, 18 px above the window's edge. The column's height is
 * returned for the new toast to hold, so the page's end does not get shorter (`32e`). `null` when a
 * server toast is still in sight: it stays where it is, and the new one stands above it.
 *
 * Script rather than CSS: a toast that left is hidden by its animation's end state, which no
 * selector reads, and a height the column had is no value CSS keeps.
 */
export function handOverGoneToasts(own: Element): number | null {
  let stack = own.closest(`[${TOAST_STACK_ATTRIBUTE}]`)
  if (stack === null) return null
  let gone = [...stack.querySelectorAll<HTMLElement>(`[${TOAST_ATTRIBUTE}]`)].filter(
    (toast) => !own.contains(toast),
  )
  if (gone.length === 0) return null
  if (gone.some((toast) => toast.checkVisibility({ visibilityProperty: true }))) return null
  let height = stack.getBoundingClientRect().height
  for (let toast of gone) toast.hidden = true
  return height
}
