import { createContextKey, type Middleware } from 'remix/router'

import type { SignatureStore } from '../data/signatures.server.ts'

/**
 * The images of signatures, read with `context.get(Signatures)`. No default value: reading it
 * before `loadSignatures()` has run fails loudly.
 */
export const Signatures = createContextKey<SignatureStore>()

/** Puts the signatures on the request context. */
export function loadSignatures(
  store: SignatureStore,
): Middleware<{ key: typeof Signatures; value: SignatureStore }> {
  return (context, next) => {
    context.set(Signatures, store)
    return next()
  }
}
