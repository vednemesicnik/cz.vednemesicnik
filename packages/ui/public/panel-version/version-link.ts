/**
 * Which build of the app runs: the shape of `RunningVersion` in
 * `@vednemesicnik/server-kit/running-version.ts`, which this package does not depend on. Each
 * app's typecheck holds the two together where its panel hands one to the other.
 */
export type PanelVersionValue =
  | { kind: 'release'; tag: string; version: string }
  | { kind: 'commit'; commit: string }
  | { kind: 'development' }

const REPOSITORY = 'https://github.com/vednemesicnik/cz.vednemesicnik'

/**
 * Where the version line links: a release's notes, or the page of the one commit when no tag
 * stands for it.
 *
 * @returns The value shown after _Verze_ and its page, or `null` for a development build.
 */
export function versionLink(version: PanelVersionValue): { href: string; value: string } | null {
  if (version.kind === 'release') {
    return { href: `${REPOSITORY}/releases/tag/${version.tag}`, value: version.version }
  }
  if (version.kind === 'commit') {
    return { href: `${REPOSITORY}/commit/${version.commit}`, value: version.commit }
  }
  return null
}
