/**
 * Set on the column that holds every toast of the page (`Toasts`), so that the browser's toasts
 * find the server's beside them (`32e`).
 */
export const TOAST_STACK_ATTRIBUTE = 'data-toast-stack'

/**
 * The close button of another toast in the same column that is in sight, where keyboard focus
 * goes when one of two toasts is closed (`32e`); `null` when there is none, and the element before
 * the closed toast takes it (`11g`).
 */
export function otherToastClose(toast: Element): HTMLElement | null {
  let stack = toast.closest(`[${TOAST_STACK_ATTRIBUTE}]`)
  if (stack === null) return null
  for (let other of stack.querySelectorAll<HTMLElement>('.vdm-toast')) {
    if (other === toast || !other.checkVisibility({ visibilityProperty: true })) continue
    let close = other.querySelector<HTMLElement>('.vdm-toast__close')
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
  let gone = [...stack.querySelectorAll<HTMLElement>('.vdm-toast')].filter(
    (toast) => !own.contains(toast),
  )
  if (gone.length === 0) return null
  if (gone.some((toast) => toast.checkVisibility({ visibilityProperty: true }))) return null
  let height = stack.getBoundingClientRect().height
  for (let toast of gone) toast.hidden = true
  return height
}
