import { createContextKey, type Middleware } from 'remix/router'

import { createSignatureStore, type SignatureStore } from '../data/signatures.server.ts'
import { defaultDatabase } from './database.server.ts'

/**
 * The images of signatures, read with `context.get(Signatures)`.
 *
 * No default value, for the reason `Repository` has none: reading it before the middleware has run
 * should fail loudly.
 */
export const Signatures = createContextKey<SignatureStore>()

let shared: SignatureStore | null = null

/** The one store of signatures the process runs on, which the scheduler's documents need too. */
export function defaultSignatureStore(): SignatureStore {
  shared ??= createSignatureStore(defaultDatabase())
  return shared
}

/** Puts the signatures on the request context: the process's own, or the store a test passes. */
export function loadSignatures(
  store: SignatureStore = defaultSignatureStore(),
): Middleware<{ key: typeof Signatures; value: SignatureStore }> {
  return (context, next) => {
    context.set(Signatures, store)
    return next()
  }
}
