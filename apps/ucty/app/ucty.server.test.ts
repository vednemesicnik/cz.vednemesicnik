import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import type { Environment } from './environment.server.ts'
import { createUcty } from './ucty.server.ts'

async function inTemporaryDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  let directory = await mkdtemp(join(tmpdir(), 'ucty-'))
  try {
    await run(directory)
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
}

/** Runs `check` against the app started on `environment`, closing it whatever happens. */
async function withApp(
  environment: Environment,
  check: (fetch: (path: string) => Promise<Response>) => Promise<void>,
): Promise<void> {
  let app = await createUcty(environment)
  try {
    await check((path) => app.fetch(new Request(new URL(path, 'http://localhost'))))
  } finally {
    await app.close()
  }
}

describe('createUcty', () => {
  it('creates the database at DATABASE_PATH and writes the migration journal', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'ucty.sqlite')
      await withApp({ DATABASE_PATH: path, NODE_ENV: 'test' }, async () => {})

      assert.equal(existsSync(path), true)
      let connection = new DatabaseSync(path)
      try {
        let tables = connection
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all()
          .map((row) => row.name)
        assert.ok(
          tables.some((name) => typeof name === 'string' && name.includes('migration')),
          tables.join(', '),
        )
      } finally {
        connection.close()
      }
    })
  })

  it('draws the placeholder with the design system stylesheet outside production', async () => {
    await withApp({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' }, async (fetch) => {
      let response = await fetch('/')
      let body = await response.text()

      assert.equal(response.status, 200)
      assert.match(body, /<link rel="stylesheet" href="\/assets\/ui\/ds\/[^"]+"/)
      assert.match(body, /<title>Účty<\/title>/)
    })
  })

  it('answers 404 on every path in production, files and assets included', async () => {
    await withApp({ DATABASE_PATH: ':memory:', NODE_ENV: 'production' }, async (fetch) => {
      for (let path of ['/', '/favicon.svg', '/assets/ui/ds/styles.css', '/anything']) {
        let response = await fetch(path)
        assert.equal(response.status, 404, path)
      }
    })
  })

  it('treats a missing NODE_ENV as production', async () => {
    await withApp({ DATABASE_PATH: ':memory:' }, async (fetch) => {
      assert.equal((await fetch('/')).status, 404)
    })
  })

  it('closes once, however often it is asked', async () => {
    let app = await createUcty({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
    let first = app.close()
    assert.equal(app.close(), first)
    await first
  })
})
