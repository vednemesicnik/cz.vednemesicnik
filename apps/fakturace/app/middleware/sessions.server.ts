import { createContextKey, type Middleware } from 'remix/router'

import {
  createSqliteSessionStorage,
  type SignInDirectory,
} from '../data/sqlite-session-storage.server.ts'
import { defaultDatabase } from './repository.server.ts'

/**
 * Read with `context.get(SignIns)`, or the `context.signIns` shorthand.
 *
 * No default value, for the reason `Repository` has none: reading it before the
 * middleware has run should fail loudly rather than hand back a second, empty store.
 */
export const SignIns = createContextKey<SignInDirectory>()

let shared: ReturnType<typeof createSqliteSessionStorage> | null = null

/**
 * The one session store the process runs on, built on first use.
 *
 * It is handed to two things — `session()`, which reads and writes the current session,
 * and `loadSignIns()`, which lets `/settings/account` list and end them — and it has to be
 * the same object: they are two views of one table, and a second instance would sweep the
 * expired rows a second time for nothing.
 *
 * Memoised rather than module-level so that importing this file, which a test may do only
 * to reach the middleware, does not open a database as a side effect.
 */
export function defaultSessionStorage(): ReturnType<typeof createSqliteSessionStorage> {
  shared ??= createSqliteSessionStorage(defaultDatabase())
  return shared
}

/**
 * Puts the sign-in directory on the request context.
 *
 * Passing an explicit store is how a test gets an isolated one, exactly as
 * `loadRepository` does.
 */
export function loadSignIns(
  directory: SignInDirectory = defaultSessionStorage(),
): Middleware<{ key: typeof SignIns; property: 'signIns'; value: SignInDirectory }> {
  return (context, next) => {
    context.set(SignIns, directory)
    return next()
  }
}
