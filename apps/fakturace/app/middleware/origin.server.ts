import { createContextKey, type Middleware } from 'remix/router'

/**
 * Where the app is reached, for an address that leaves it, as in an e-mail. No default value:
 * reading it before `loadOrigin()` has run fails loudly.
 */
export const AppOrigin = createContextKey<string>()

/** Puts the app's own origin on the request context. */
export function loadOrigin(origin: string): Middleware<{ key: typeof AppOrigin; value: string }> {
  return (context, next) => {
    context.set(AppOrigin, origin)
    return next()
  }
}
