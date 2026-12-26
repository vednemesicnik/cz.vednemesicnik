import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createAssets } from './assets.ts'
import type { Environment } from './environment.server.ts'
import { createPortal } from './portal.server.ts'

/** Every variable production requires, fictional. */
const PRODUCTION: Environment = {
  APP_ORIGIN: 'https://portal.vednemesicnik.test',
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  DATABASE_PATH: ':memory:',
  GAS_GROUP_MEMBERSHIP_SECRET: 'fake-membership-secret',
  GAS_GROUP_MEMBERSHIP_URL: 'https://script.google.test/macros/s/membership/exec',
  GOOGLE_CLIENT_ID: 'fake-client-id',
  GOOGLE_CLIENT_SECRET: 'fake-client-secret',
  INITIAL_ADMIN_EMAIL: 'marie.horakova@vednemesicnik.test',
  NODE_ENV: 'production',
  SESSION_SECRET: 'fake-session-secret',
}

async function inTemporaryDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  let directory = await mkdtemp(join(tmpdir(), 'portal-'))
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
  let app = await createPortal(environment)
  try {
    await check((path) => app.fetch(new Request(new URL(path, 'http://localhost'))))
  } finally {
    await app.close()
  }
}

describe('createPortal', () => {
  it('creates the database at DATABASE_PATH and writes the migration journal', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'portal.sqlite')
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

  it('draws the sign-in with the design system stylesheet outside production', async () => {
    await withApp({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' }, async (fetch) => {
      let home = await fetch('/')
      assert.equal(home.status, 303)
      assert.match(home.headers.get('Location') ?? '', /^\/sign-in\/google\?silent=1&/)

      let response = await fetch('/sign-in')
      let body = await response.text()

      assert.equal(response.status, 200)
      assert.match(body, /<link rel="stylesheet" href="\/assets\/ui\/public\/[^"]+"/)
      assert.match(body, /<title>Přihlášení · Portál<\/title>/)
      assert.equal((await fetch('/favicon.svg')).status, 200)
    })
  })

  it('serves the sign-in, the manual, its files and assets in production', async () => {
    /* Production fingerprints the assets, so their addresses come from the asset server. */
    let assets = await createAssets(PRODUCTION)
    let { scriptEntry, stylesheetHref } = assets
    await assets.close()

    await withApp(PRODUCTION, async (fetch) => {
      let home = await fetch('/')
      assert.equal(home.status, 303)
      assert.match(home.headers.get('Location') ?? '', /^\/sign-in\/google\?silent=1&/)

      let paths = ['/sign-in', '/manual', '/favicon.svg', stylesheetHref, scriptEntry.href]
      for (let path of paths) {
        let response = await fetch(path)
        assert.equal(response.status, 200, path)
      }
      assert.equal((await fetch('/anything')).status, 404)
    })
  })

  it('treats a missing NODE_ENV as production', async () => {
    /* Only production refuses to start without an administrator. */
    await assert.rejects(
      createPortal({ ...PRODUCTION, INITIAL_ADMIN_EMAIL: undefined, NODE_ENV: undefined }),
      /Správci nemají žádný účet a chybí INITIAL_ADMIN_EMAIL\./,
    )
  })

  it('refuses production without APP_ORIGIN before it opens the database', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'portal.sqlite')
      await assert.rejects(
        createPortal({ ...PRODUCTION, APP_ORIGIN: undefined, DATABASE_PATH: path }),
        /APP_ORIGIN/,
      )
      assert.equal(existsSync(path), false)
    })
  })

  it('refuses production without an administrator to start from', async () => {
    await assert.rejects(
      createPortal({ ...PRODUCTION, INITIAL_ADMIN_EMAIL: undefined }),
      /INITIAL_ADMIN_EMAIL/,
    )
  })

  it('refuses an INITIAL_ADMIN_EMAIL off the domain', async () => {
    await assert.rejects(
      createPortal({ ...PRODUCTION, INITIAL_ADMIN_EMAIL: 'petr.svoboda@external.test' }),
      /INITIAL_ADMIN_EMAIL/,
    )
  })

  it('refuses the fakes in production', async () => {
    await assert.rejects(
      createPortal(PRODUCTION, { checkMembership: async () => ({ status: 'unavailable' }) }),
      /Falešná služba členství/,
    )
  })

  it('refuses a source without its URL, with a short secret, or not on https in production', async () => {
    let secret = 'tajemstvi-zdroje-nejmene-32-znaku-dlouhe'
    await assert.rejects(
      createPortal({ ...PRODUCTION, SOURCE_SECRET_PUBLIKACE: secret }),
      /SOURCE_URL_PUBLIKACE/,
    )
    await assert.rejects(
      createPortal({
        ...PRODUCTION,
        SOURCE_SECRET_PUBLIKACE: 'kratke',
        SOURCE_URL_PUBLIKACE: 'https://publikace.vednemesicnik.test',
      }),
      /SOURCE_SECRET_PUBLIKACE/,
    )
    await assert.rejects(
      createPortal({
        ...PRODUCTION,
        SOURCE_SECRET_PUBLIKACE: secret,
        SOURCE_URL_PUBLIKACE: 'http://publikace.vednemesicnik.test',
      }),
      /SOURCE_URL_PUBLIKACE/,
    )
  })

  it('refuses the fake sources in production', async () => {
    await assert.rejects(createPortal(PRODUCTION, { sources: [] }), /Falešné zdroje/)
  })

  it('sends its referrer to no other site, from a page and a redirect alike', async () => {
    await withApp({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' }, async (fetch) => {
      for (let path of ['/sign-in', '/']) {
        let response = await fetch(path)
        assert.equal(response.headers.get('Referrer-Policy'), 'same-origin', path)
      }
    })
  })

  it('closes once, however often it is asked', async () => {
    let app = await createPortal({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
    let first = app.close()
    assert.equal(app.close(), first)
    await first
  })
})
