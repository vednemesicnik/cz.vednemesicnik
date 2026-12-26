import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { PAGE_REQUEST } from '@vednemesicnik/server-kit/fixtures/error-page.ts'
import { describe, it } from 'remix/test'

import { createAssets } from './assets.ts'
import type { Environment } from './environment.server.ts'
import { createUkoly } from './ukoly.server.ts'

/** Every variable production requires, fictional. */
const PRODUCTION: Environment = {
  APP_ORIGIN: 'https://ukoly.vednemesicnik.test',
  DATABASE_PATH: ':memory:',
  NODE_ENV: 'production',
}

async function inTemporaryDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  let directory = await mkdtemp(join(tmpdir(), 'ukoly-'))
  try {
    await run(directory)
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
}

/** Runs `check` against the app started on `environment`, closing it whatever happens. */
async function withApp(
  environment: Environment,
  check: (fetch: (path: string, headers?: HeadersInit) => Promise<Response>) => Promise<void>,
): Promise<void> {
  let app = await createUkoly(environment)
  try {
    await check((path, headers) =>
      app.fetch(new Request(new URL(path, 'http://localhost'), { headers })),
    )
  } finally {
    await app.close()
  }
}

describe('createUkoly', () => {
  it('creates the database at DATABASE_PATH and writes the migration journal', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'ukoly.sqlite')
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
      assert.match(body, /<link rel="stylesheet" href="\/assets\/ui\/public\/[^"]+"/)
      assert.match(body, /<title>Úkoly<\/title>/)
      assert.equal((await fetch('/favicon.svg')).status, 200)
    })
  })

  it('answers 404 on every path in production, files and assets included', async () => {
    /* Production fingerprints the assets, so their addresses come from the asset server. */
    let assets = await createAssets(PRODUCTION)
    let { scriptEntry, stylesheetHref } = assets
    await assets.close()

    await withApp(PRODUCTION, async (fetch) => {
      for (let path of ['/', '/favicon.svg', stylesheetHref, scriptEntry.href, '/anything']) {
        let response = await fetch(path)
        assert.equal(response.status, 404, path)
      }
    })
  })

  it('draws no page of its own for a person the gate turns away', async () => {
    await withApp(PRODUCTION, async (fetch) => {
      let response = await fetch('/', PAGE_REQUEST)

      assert.equal(response.status, 404)
      assert.equal(await response.text(), 'Not Found')
    })
  })

  it('treats a missing NODE_ENV as production', async () => {
    await withApp({ ...PRODUCTION, NODE_ENV: undefined }, async (fetch) => {
      assert.equal((await fetch('/')).status, 404)
    })
  })

  it('refuses production without APP_ORIGIN before it opens the database', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'ukoly.sqlite')
      await assert.rejects(
        createUkoly({ ...PRODUCTION, APP_ORIGIN: undefined, DATABASE_PATH: path }),
        /APP_ORIGIN/,
      )
      assert.equal(existsSync(path), false)
    })
  })

  it('closes once, however often it is asked', async () => {
    let app = await createUkoly({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
    let first = app.close()
    assert.equal(app.close(), first)
    await first
  })
})
