import { type Environment, isProduction } from './environment.server.ts'

/**
 * Whether work not yet released shows: only where the app does not run as production
 * (`NODE_ENV` `development` or `test`). Every gate calls this, never `NODE_ENV` itself, so one
 * `git grep isUnreleased` lists them all (docs/_branching-model.md § Unreleased work behind a
 * gate).
 *
 * It takes the environment the app was handed, because nothing under `app/` reads
 * `process.env`.
 */
export function isUnreleased(environment: Environment): boolean {
  return !isProduction(environment)
}
