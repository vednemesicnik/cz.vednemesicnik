import { globSync, readFileSync } from 'node:fs'

import { expect, test } from 'vitest'

const MANIFESTS = globSync([
  'package.json',
  'apps/*/package.json',
  'packages/*/package.json',
])

const EXACT = /^(\d+\.\d+\.\d+(-[\w.-]+)?|workspace:\*)$/

// `saveExact` in pnpm-workspace.yaml makes `pnpm add` write them so; this catches a range
// written by hand.
test.each(MANIFESTS)(
  '%s names every dependency by its exact version',
  (path) => {
    const manifest = JSON.parse(readFileSync(path, 'utf8'))
    const ranges = [
      'dependencies',
      'devDependencies',
      'optionalDependencies',
      'peerDependencies',
    ]
      .flatMap((group) => Object.entries<string>(manifest[group] ?? {}))
      .filter(([, version]) => !EXACT.test(version))

    expect(ranges).toEqual([])
  },
)
