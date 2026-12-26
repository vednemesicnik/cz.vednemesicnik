import { execFileSync, spawnSync } from 'node:child_process'

/*
 * Refuses a commit that changes or deletes a migration other databases have already run: one
 * that is on `dev` or `main`. A Remix app then answers 503 (its journal keeps a sha256 of every
 * applied `up.sql`), and Prisma reports a drift. The pre-commit hook runs it.
 *
 * A migration that is only on its branch may still be edited, and so may any `down.sql`, which
 * the journal does not check. A clone without the two branches has nothing to compare with, and
 * passes.
 */

const SHARED_BRANCHES = ['origin/dev', 'origin/main']

const MIGRATION =
  /^apps\/[^/]+\/(db\/migrations\/[^/]+\/up|prisma\/migrations\/[^/]+\/migration)\.sql$/

/** The id of a file's content at `revision`, or undefined where it is not there. */
function contentAt(revision: string, file: string): string | undefined {
  const { status, stdout } = spawnSync(
    'git',
    ['rev-parse', '--verify', '--quiet', `${revision}:${file}`],
    { encoding: 'utf8' },
  )
  return status === 0 ? stdout.trim() : undefined
}

// Added files too: in a merge commit, a migration that arrives from `dev` is new to the branch.
const changed = execFileSync(
  'git',
  [
    'diff',
    '--cached',
    '--no-renames',
    '--diff-filter=AMDT',
    '--name-only',
    '-z',
  ],
  { encoding: 'utf8' },
)
  .split('\0')
  .filter((file) => MIGRATION.test(file))

const refused = changed.filter((file) => {
  // An empty revision names the index: what the commit would hold.
  const staged = contentAt('', file)
  return SHARED_BRANCHES.some((branch) => {
    const shared = contentAt(branch, file)
    return shared !== undefined && shared !== staged
  })
})

if (refused.length > 0) {
  console.error(
    [
      'These migrations are on dev or main, so other databases have run them:',
      ...refused.map((file) => `  ${file}`),
      'Put them back (git restore --staged --worktree <file>) and write a new migration instead.',
    ].join('\n'),
  )
  process.exitCode = 1
}
