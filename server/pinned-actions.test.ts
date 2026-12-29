import { globSync, readFileSync } from 'node:fs'

import { expect, test } from 'vitest'

const FILES = globSync([
  '.github/workflows/*.{yml,yaml}',
  '.github/actions/**/action.{yml,yaml}',
])

const USES = /^\s*(?:-\s+)?["']?uses["']?\s*:\s*(.+)$/

// A path in this repository has no version of its own.
const LOCAL = /^["']?\.\//

// Dependabot rewrites the comment only when it ends in the whole version (log 0242).
const PINNED = /^[\w.-]+(\/[\w.-]+)+@[0-9a-f]{40} # v?\d+\.\d+(\.\d+)?$/

// A tag can be moved to other code, and some of these jobs hold a Fly token.
test.each(FILES)('%s pins every action to a commit', (path) => {
  const unpinned = readFileSync(path, 'utf8')
    .split('\n')
    .flatMap((line) => USES.exec(line)?.[1]?.trimEnd() ?? [])
    .filter((action) => !LOCAL.test(action) && !PINNED.test(action))

  expect(unpinned).toEqual([])
})
