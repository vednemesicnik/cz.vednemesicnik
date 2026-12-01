import { databasePath } from './data/database.server.ts'

/**
 * The app's configuration, read from the record `createUcty` was handed and never from
 * `process.env`, so that a host can give the app values of its own under the names it expects.
 *
 * **Production is the default.** A development fallback applies only when `NODE_ENV` asks for it
 * by name (`isProduction()`), and production never falls back: a variable it requires throws at
 * startup, where somebody will notice.
 */

/** The variables the app is started with, by the names `.env.example` documents. */
export type Environment = Readonly<Record<string, string | undefined>>

/**
 * Whether the app runs as production: always, unless `NODE_ENV` is `development` (`app:dev`,
 * `app:fake`) or `test` (`remix test`).
 *
 * Unset, empty or misspelt means production, so a host that forgets the value meets the
 * refusals and the release gate rather than the development fallbacks.
 */
export function isProduction(environment: Environment): boolean {
  let mode = environment.NODE_ENV
  return mode !== 'development' && mode !== 'test'
}

/**
 * Every read that refuses a deployment, before anything is opened, so a host that started the
 * app keeps nothing of it. A variable production requires is read here as well as where it is
 * used.
 */
export function checkConfiguration(environment: Environment): void {
  databasePath(environment)
}
