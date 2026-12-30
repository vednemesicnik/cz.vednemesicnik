import { createContextKey, type Middleware } from 'remix/router'
import { type TakenToast, takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

/** The report the previous request left for this page, which `Layout` draws. */
export const ToastKey = createContextKey<TakenToast | null>(null)

/**
 * Picks the report up before the page is drawn: the page renders as a stream, so one cleared while
 * drawing could be cleared after the session was written back, and be shown on every page.
 */
export function takeToasts(): Middleware<{ key: typeof ToastKey; value: TakenToast | null }> {
  return (context, next) => {
    context.set(ToastKey, takeToast(context) ?? null)
    return next()
  }
}
