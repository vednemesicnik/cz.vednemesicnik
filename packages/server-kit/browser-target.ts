import browserslist from 'browserslist'
import type { AssetServerOptions } from 'remix/assets'

type AssetTarget = NonNullable<AssetServerOptions['target']>
type TargetName = Exclude<keyof AssetTarget, 'es' | 'ie'>

/*
 * browserslist's names for the engines the asset server compiles for. The mobile builds of
 * Chrome and Firefox and Android's WebView are left out: they follow the newest release, above
 * their desktop floor.
 */
const TARGET_NAMES: Record<string, TargetName> = {
  chrome: 'chrome',
  edge: 'edge',
  firefox: 'firefox',
  ios_saf: 'ios',
  opera: 'opera',
  safari: 'safari',
  samsung: 'samsung',
}

/**
 * The asset server's `target` for a list of browsers as browserslist answers it
 * (`['chrome 125', 'ios_saf 17.4-17.5', …]`): the lowest version of each engine, the low end of
 * a range.
 */
export function browserTarget(browsers: string[]): AssetTarget {
  let target: AssetTarget = {}
  for (let browser of browsers) {
    let [name = '', versions = ''] = browser.split(' ')
    let key = TARGET_NAMES[name]
    let version = versions.split('-')[0]
    if (key === undefined || version === undefined) continue
    let current = target[key]
    if (current === undefined || Number.parseFloat(version) < Number.parseFloat(current)) {
      target[key] = version as AssetTarget[TargetName]
    }
  }
  return target
}

/**
 * The `target` for the floor `.browserslistrc` in `rootDir` names. Throws when there is none, as
 * browserslist would otherwise fall back to its `defaults` without a word.
 */
export function floorTarget(rootDir: string): AssetTarget {
  if (browserslist.loadConfig({ path: rootDir }) === undefined) {
    throw new Error(`No .browserslistrc for the asset server in ${rootDir}.`)
  }
  return browserTarget(browserslist(undefined, { path: rootDir }))
}
