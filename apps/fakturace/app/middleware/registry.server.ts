import { createContextKey, type Middleware } from 'remix/router'

import type { Registry as BusinessRegistry } from '../registry/registry.server.ts'
import { createRegistry } from '../registry/registry.server.ts'

/**
 * Read with `context.get(Registry)`, or the `context.registry` shorthand.
 *
 * No default value, for the reason `Mail` has none: reading it before `loadRegistry()` has run
 * should fail loudly rather than answer from a register nobody configured.
 */
export const Registry = createContextKey<BusinessRegistry>()

let shared: BusinessRegistry | null = null

/**
 * The one register the process asks, built on first use.
 *
 * Memoised for the reason `defaultMailSend` is: `loadRegistry()` runs while the router is being
 * built, which is what makes a production process with no `REGISTRY_MODE` die at boot.
 */
export function defaultRegistry(): BusinessRegistry {
  shared ??= createRegistry()
  return shared
}

/** Puts the register on the request context. Passing one is how a test counts its lookups. */
export function loadRegistry(
  registry: BusinessRegistry = defaultRegistry(),
): Middleware<{ key: typeof Registry; property: 'registry'; value: BusinessRegistry }> {
  return (context, next) => {
    context.set(Registry, registry)
    return next()
  }
}
