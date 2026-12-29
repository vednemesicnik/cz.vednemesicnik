import { createContextKey, type Middleware } from 'remix/router'

import type { Registry as BusinessRegistry } from '../registry/registry.server.ts'

/**
 * Read with `context.get(Registry)`, or the `context.registry` shorthand. No default value:
 * reading it before `loadRegistry()` has run fails loudly.
 */
export const Registry = createContextKey<BusinessRegistry>()

/** Puts the business register on the request context. */
export function loadRegistry(
  registry: BusinessRegistry,
): Middleware<{ key: typeof Registry; property: 'registry'; value: BusinessRegistry }> {
  return (context, next) => {
    context.set(Registry, registry)
    return next()
  }
}
