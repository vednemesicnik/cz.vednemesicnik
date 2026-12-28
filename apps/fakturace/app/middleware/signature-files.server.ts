import { createContextKey, type Middleware } from 'remix/router'

import { signatureStorage, type SignatureStore } from '../data/signature-storage.server.ts'

/**
 * Where the signature's bytes are read and written — `context.get(SignatureFiles)`.
 *
 * On the context rather than reached for directly, so that a test can hand the controller a
 * store in a temporary directory. Until it was, nothing could exercise the route that serves
 * a signature without writing into the app's own `db/blobs`, and the route spent its whole
 * life throwing on every request that found a file: `Response` does not take the store's
 * `LazyFile` as a body. A `<img>` cannot report that, and no test could see it.
 *
 * No default value, for the reason `Repository` has none: reading it before the middleware
 * has run should fail loudly rather than quietly open a second store nobody configured.
 */
export const SignatureFiles = createContextKey<SignatureStore>()

/**
 * Puts the signature store on the request context.
 *
 * One per process — it holds a directory and nothing that belongs to a person. Passing an
 * explicit one is how a test gets a stand-in.
 */
export function loadSignatureFiles(
  store: SignatureStore = signatureStorage(),
): Middleware<{ key: typeof SignatureFiles; value: SignatureStore }> {
  return (context, next) => {
    context.set(SignatureFiles, store)
    return next()
  }
}
