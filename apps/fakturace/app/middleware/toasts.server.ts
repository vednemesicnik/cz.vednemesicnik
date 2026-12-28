import type { Middleware } from 'remix/router'

import type { ArrivalNotice } from '../ui/arrival-banner/component.tsx'
import { Arrival, takeArrivalNotice } from '../ui/arrival-banner/component.tsx'
import type { Toast } from '../ui/toast.tsx'
import { Toasts, takeToast } from '../ui/toast.tsx'

/**
 * Picks up the message the previous request left behind.
 *
 * Deliberately here and not in the component that draws it. The page renders as a
 * stream, so clearing the message during rendering can happen after the session has
 * already been written back — leaving it in place, to be shown again on the next page,
 * and the one after that. Reading it inside the middleware chain puts the `unset` safely
 * before the response is built.
 */
export function takeToasts(): Middleware<{
  key: typeof Toasts
  property: 'toasts'
  value: readonly Toast[]
}> {
  return (context, next) => {
    let toast = takeToast(context)
    context.set(Toasts, toast === undefined ? [] : [toast])

    return next()
  }
}

/**
 * The same errand for the banner a redirect left behind.
 *
 * Beside the toast because the reason is the same one, word for word: the `unset` has to happen
 * before the response is built, or a streamed render clears it after the session has been
 * written back and it reappears on every page. Two middlewares rather than one because each
 * provides its own context key, and a single one claiming both would have to lie about which.
 */
export function takeArrival(): Middleware<{
  key: typeof Arrival
  property: 'arrival'
  value: ArrivalNotice | undefined
}> {
  return (context, next) => {
    context.set(Arrival, takeArrivalNotice(context))

    return next()
  }
}
