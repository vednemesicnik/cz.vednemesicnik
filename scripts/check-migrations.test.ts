import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import { afterEach, beforeEach, expect, it } from 'vitest'

const SCRIPT = resolve('scripts/check-migrations.ts')

const REMIX_MIGRATION = 'apps/kiosk/db/migrations/20260101000000_first/up.sql'
const PRISMA_MIGRATION =
  'apps/shop/prisma/migrations/20260101000000_first/migration.sql'

// A Git hook hands its repository down in GIT_* variables, which would point the fixture's
// commands at this one.
const environment = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
)

let repository: string

function git(...parameters: string[]) {
  execFileSync('git', parameters, {
    cwd: repository,
    env: environment,
    stdio: 'pipe',
  })
}

function write(file: string, content: string) {
  mkdirSync(dirname(join(repository, file)), { recursive: true })
  writeFileSync(join(repository, file), content)
}

function commit() {
  git('add', '--all')
  git('commit', '--quiet', '--no-verify', '--message=test')
}

function check() {
  git('add', '--all')
  return spawnSync('node', [SCRIPT], {
    cwd: repository,
    encoding: 'utf8',
    env: environment,
  })
}

beforeEach(() => {
  repository = mkdtempSync(join(tmpdir(), 'check-migrations-'))
  git('init', '--quiet')
  // A CI runner has no identity of its own, and a merge asks for one as a commit does.
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@vednemesicnik.test')
  git('config', 'commit.gpgsign', 'false')
  write(REMIX_MIGRATION, 'CREATE TABLE a (id TEXT) STRICT;')
  write(REMIX_MIGRATION.replace('up.sql', 'down.sql'), 'DROP TABLE a;')
  write(PRISMA_MIGRATION, 'CREATE TABLE b (id TEXT);')
  commit()
  git('update-ref', 'refs/remotes/origin/dev', 'HEAD')
})

afterEach(() => {
  rmSync(repository, { force: true, recursive: true })
})

it.each([REMIX_MIGRATION, PRISMA_MIGRATION])(
  'refuses a change of %s, which is on dev',
  (file) => {
    write(file, 'CREATE TABLE changed (id TEXT);')

    const { status, stderr } = check()

    expect(status).toBe(1)
    expect(stderr).toContain(file)
  },
)

it('refuses to delete or rename a migration that is on dev', () => {
  git('mv', dirname(REMIX_MIGRATION), 'apps/kiosk/db/migrations/renamed')

  expect(check().status).toBe(1)
})

it('refuses a change of a migration that only main has', () => {
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('update-ref', '-d', 'refs/remotes/origin/dev')
  write(REMIX_MIGRATION, 'CREATE TABLE changed (id TEXT) STRICT;')

  expect(check().status).toBe(1)
})

it('lets a new migration and a change of one still on its branch through', () => {
  const file = 'apps/kiosk/db/migrations/20260102000000_second/up.sql'
  write(file, 'CREATE TABLE c (id TEXT) STRICT;')
  expect(check().status).toBe(0)

  commit()
  write(file, 'CREATE TABLE c (id TEXT, name TEXT) STRICT;')
  expect(check().status).toBe(0)
})

it('lets a down.sql change, and a migration be put back as dev has it', () => {
  write(
    REMIX_MIGRATION.replace('up.sql', 'down.sql'),
    'DROP TABLE IF EXISTS a;',
  )
  expect(check().status).toBe(0)

  write(REMIX_MIGRATION, 'broken')
  commit()
  write(REMIX_MIGRATION, 'CREATE TABLE a (id TEXT) STRICT;')
  expect(check().status).toBe(0)
})

it('refuses a migration that a merge brings from dev and changes', () => {
  const file = 'apps/kiosk/db/migrations/20260102000000_second/up.sql'
  git('switch', '--quiet', '--create', 'feature')
  git('switch', '--quiet', '--detach')
  write(file, 'CREATE TABLE c (id TEXT) STRICT;')
  commit()
  git('update-ref', 'refs/remotes/origin/dev', 'HEAD')
  git('switch', '--quiet', 'feature')
  git('merge', '--quiet', '--no-commit', '--no-ff', 'origin/dev')
  expect(check().status).toBe(0)

  write(file, 'CREATE TABLE changed (id TEXT) STRICT;')
  expect(check().status).toBe(1)
})

it('passes where neither branch is known', () => {
  git('update-ref', '-d', 'refs/remotes/origin/dev')
  write(REMIX_MIGRATION, 'CREATE TABLE changed (id TEXT) STRICT;')

  expect(check().status).toBe(0)
})
