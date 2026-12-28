import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createFakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { describe, it } from 'remix/test'

import { createAssets } from './assets.ts'
import { migrateDatabase, openDatabase } from './data/database.server.ts'
import { createPeopleStore } from './data/people.server.ts'
import type { Environment } from './environment.server.ts'
import { routes } from './routes.ts'
import { createUkoly } from './ukoly.server.ts'

/** Every variable production requires, fictional. */
const PRODUCTION: Environment = {
  APP_ORIGIN: 'https://ukoly.vednemesicnik.test',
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

  it('draws the sign-in with the design system stylesheet outside production', async () => {
    await withApp({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' }, async (fetch) => {
      let response = await fetch(routes.signIn.href())
      let body = await response.text()

      assert.equal(response.status, 200)
      assert.match(body, /<link rel="stylesheet" href="\/assets\/ui\/public\/[^"]+"/)
      assert.match(body, /<title>Přihlášení · Úkoly<\/title>/)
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

      for (let path of [
        routes.signIn.href(),
        '/manual',
        '/favicon.svg',
        stylesheetHref,
        scriptEntry.href,
      ]) {
        let response = await fetch(path)
        assert.equal(response.status, 200, path)
      }
      assert.equal((await fetch('/anything')).status, 404)
    })
  })

  it('treats a missing NODE_ENV as production', async () => {
    /* Only production refuses to start without an administrator. */
    await assert.rejects(
      createUkoly({ ...PRODUCTION, INITIAL_ADMIN_EMAIL: undefined, NODE_ENV: undefined }),
      /INITIAL_ADMIN_EMAIL/,
    )
  })

  it('refuses production without a variable it requires before it opens the database', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'ukoly.sqlite')
      for (let name of [
        'APP_ORIGIN',
        'AUTHORIZED_DOMAIN',
        'GAS_GROUP_MEMBERSHIP_SECRET',
        'GAS_GROUP_MEMBERSHIP_URL',
        'GOOGLE_CLIENT_ID',
        'GOOGLE_CLIENT_SECRET',
        'SESSION_SECRET',
      ]) {
        await assert.rejects(
          createUkoly({ ...PRODUCTION, DATABASE_PATH: path, [name]: undefined }),
          new RegExp(name),
          name,
        )
      }
      assert.equal(existsSync(path), false)
    })
  })

  it('refuses production without an administrator to start from', async () => {
    await assert.rejects(
      createUkoly({ ...PRODUCTION, INITIAL_ADMIN_EMAIL: undefined }),
      /INITIAL_ADMIN_EMAIL/,
    )
  })

  it('refuses a short secret of Portál', async () => {
    await assert.rejects(
      createUkoly({ ...PRODUCTION, SOURCE_SECRET_PORTAL: 'short' }),
      /SOURCE_SECRET_PORTAL musí mít aspoň 32 znaků\./,
    )
  })

  it('answers Portál in production with its secret set, and refuses a question signed by another', async () => {
    let secret = 'portal-secret-of-at-least-thirty-two-characters'
    let withSecret = { ...PRODUCTION, SOURCE_SECRET_PORTAL: secret }
    for (let [environment, signedWith, status] of [
      [PRODUCTION, secret, 404],
      [withSecret, `${secret}-other`, 401],
      [withSecret, secret, 200],
    ] as const) {
      let app = await createUkoly(environment)
      try {
        let path = new URL(routes.api.portal.waiting.href(), PRODUCTION.APP_ORIGIN)
        let question = JSON.stringify({ email: 'jana.novakova@vednemesicnik.test' })
        let envelope = signEnvelope(signedWith, question, Math.floor(Date.now() / 1000))
        let response = await app.fetch(
          new Request(path, { body: JSON.stringify(envelope), method: 'POST' }),
        )
        assert.equal(response.status, status)
        /* No board, so no group is asked and there is no card. */
        if (status === 200) assert.deepEqual(await response.json(), { cards: [] })
      } finally {
        await app.close()
      }
    }
  })

  it('refuses the fakes in production', async () => {
    let fakeGoogle = createFakeGoogle(new Error('nobody'))
    let { check } = createFakeMembership({})
    await assert.rejects(createUkoly(PRODUCTION, { fakeGoogle }), /nikdy neběží jako produkce/)
    await assert.rejects(
      createUkoly(PRODUCTION, { checkMembership: check }),
      /nikdy neběží jako produkce/,
    )
  })

  it('sends its referrer to no other site, from a page and a redirect alike', async () => {
    await withApp({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' }, async (fetch) => {
      for (let path of ['/sign-in', '/']) {
        let response = await fetch(path)
        assert.equal(response.headers.get('Referrer-Policy'), 'same-origin', path)
      }
    })
  })

  it('deletes at its start what is past its time, and finishes it before it closes', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'ukoly.sqlite')
      let email = 'jana.novakova@vednemesicnik.test'
      let before = openDatabase(path)
      await migrateDatabase(before.database)
      let longAgo = Temporal.Instant.from('2020-12-14T02:00:00Z')
      await createPeopleStore(before.database).recordSignIn(email, 'Jana Nováková', longAgo)
      await before.close()

      await (await createUkoly({ DATABASE_PATH: path, NODE_ENV: 'test' })).close()

      let after = openDatabase(path)
      try {
        assert.equal(await createPeopleStore(after.database).find(email), null)
      } finally {
        await after.close()
      }
    })
  })

  it('reports a retention that failed, and answers on', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    let reported: unknown[] = []
    let app = await createUkoly(
      { DATABASE_PATH: ':memory:', NODE_ENV: 'test' },
      {
        lendDatabase: (database) => void database.exec('DROP TABLE solvers'),
        reportError: (error, area) => reported.push([(error as Error).message, area]),
      },
    )
    try {
      let response = await app.fetch(new Request(new URL('/sign-in', 'http://localhost')))
      assert.equal(response.status, 200)
    } finally {
      await app.close()
    }
    assert.deepEqual(reported, [['Database execution failed', 'jobs']])
    assert.match(String(logged.mock.calls[0]?.arguments[0]), /^\[jobs\] Tasks, people or sessions/)
  })

  it('closes once, however often it is asked', async () => {
    let app = await createUkoly({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
    let first = app.close()
    assert.equal(app.close(), first)
    await first
  })
})
