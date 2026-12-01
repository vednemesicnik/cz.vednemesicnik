/**
 * An app's configuration is the record its `create<App>()` was handed, never `process.env`, so
 * that a host can give the app values of its own under the names the app expects.
 *
 * **Production is the default.** A development fallback applies only when `NODE_ENV` asks for it
 * by name (`isProduction()`), and production never falls back: a variable it requires throws at
 * startup, where somebody will notice.
 */

/** The variables an app is started with, by the names its `.env.example` documents. */
export type Environment = Readonly<Record<string, string | undefined>>

/**
 * Whether the app runs as production: always, unless `NODE_ENV` is `development` (`app:dev`,
 * `app:fake`) or `test` (`remix test`).
 *
 * Unset, empty or misspelt means production, because the development fallbacks are public
 * secrets and cookies without `Secure`: a host that forgets the value has to meet the refusals,
 * not those.
 */
export function isProduction(environment: Environment): boolean {
  let mode = environment.NODE_ENV
  return mode !== 'development' && mode !== 'test'
}

/**
 * Whether work not yet released shows: only where the app does not run as production. Every gate
 * calls this, never `NODE_ENV` itself, so one `git grep isUnreleased` lists them all
 * (docs/_branching-model.md § Unreleased work behind a gate).
 */
export function isUnreleased(environment: Environment): boolean {
  return !isProduction(environment)
}

/** A variable that must be set: missing or empty throws with its Czech message. */
export function requiredVariable(environment: Environment, name: string): string {
  let value = environment[name]
  if (value === undefined || value === '') {
    throw new Error(`Chybí povinná proměnná prostředí ${name}.`)
  }
  return value
}

/** A variable that may be missing: missing or empty gives `fallback`. */
export function optionalVariable(environment: Environment, name: string, fallback = ''): string {
  let value = environment[name]
  return value === undefined || value === '' ? fallback : value
}
