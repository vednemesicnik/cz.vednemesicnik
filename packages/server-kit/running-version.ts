import { type Environment, isProduction, optionalVariable } from './environment.ts'

/** Which build of an app runs, as the panel's foot says it (design system, 2h61bu5l). */
export type RunningVersion =
  | { kind: 'release'; tag: string; version: string }
  | { kind: 'commit'; commit: string }
  | { kind: 'development' }

const COMMIT = /^[0-9a-f]{7,40}$/

/**
 * The tag and commit the deploy baked into the image (`VERSION`, `COMMIT`), or a development
 * build outside production. A value of another shape counts as missing, a tag of another app's
 * included, and production without either has no version to show.
 *
 * @param app The app's name in its tags, `publikace` for `publikace-v1.1.1`
 *   (`scripts/release-version.ts`).
 */
export function runningVersion(environment: Environment, app: string): RunningVersion | null {
  if (!isProduction(environment)) return { kind: 'development' }
  let tag = optionalVariable(environment, 'VERSION')
  let release = new RegExp(`^${app}-v(\\d+\\.\\d+\\.\\d+)$`).exec(tag)
  if (release) return { kind: 'release', tag, version: release[1]! }
  let commit = optionalVariable(environment, 'COMMIT')
  if (COMMIT.test(commit)) return { commit, kind: 'commit' }
  return null
}
