import { globSync, readFileSync } from 'node:fs'

import { expect, test } from 'vitest'

const FILES = globSync('.github/workflows/*.{yml,yaml}')

// Every line that may name an action, in any usual YAML form, so one not written plainly fails
// the test instead of slipping past it.
const NAMES_ACTION = /^(?!\s*#).*\buses\b["']?\s*:/

// Only a workflow of this repository goes without a commit. A local action would name actions
// of its own, which neither this test nor Dependabot's `directory: /` reads.
const LOCAL_WORKFLOW = /^ +uses: \.\/\.github\/workflows\/[\w-]+\.ya?ml$/

// Dependabot rewrites the comment only when it ends in the whole version (log 0242).
const PINNED =
  /^ +(- )?uses: [\w.-]+(\/[\w.-]+)+@[0-9a-f]{40} # v?\d+\.\d+\.\d+$/

// flyctl-actions names its versions by two numbers.
const PINNED_FLYCTL =
  /^ +(- )?uses: superfly\/flyctl-actions\/setup-flyctl@[0-9a-f]{40} # \d+\.\d+$/

const ALLOWED = [LOCAL_WORKFLOW, PINNED, PINNED_FLYCTL]

// A tag can be moved to other code, and some of these jobs hold a Fly token.
test.each(FILES)('%s pins every action to a commit', (path) => {
  const unpinned = readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter((line) => NAMES_ACTION.test(line))
    .filter((line) => !ALLOWED.some((form) => form.test(line)))

  expect(unpinned).toEqual([])
})
