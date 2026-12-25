import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { garbledForm } from '@vednemesicnik/server-kit/fixtures/garbled-form.ts'
import { describe, it } from 'remix/test'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { createFakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'

import { createFakeAccountConsent } from './fake-account-consent.server.ts'
import { createAssets } from './assets.ts'
import type { Environment } from './environment.server.ts'
import { createFakeDirectory, FAKE_DIRECTORY } from './directory/fake-directory.server.ts'
import { createFakeNotices } from './mail/fake-notices.server.ts'
import { createSchuzky } from './schuzky.server.ts'
import { browserOf, ENVIRONMENT, JAKUB } from './test-app.server.ts'

/** Every variable production requires, fictional. */
const PRODUCTION: Environment = {
  APP_ACCOUNT_EMAIL: 'schuzky.app@vednemesicnik.test',
  APP_ORIGIN: 'https://schuzky.vednemesicnik.test',
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  DATABASE_PATH: ':memory:',
  GAS_GROUP_MEMBERSHIP_SECRET: 'fake-membership-secret',
  GAS_GROUP_MEMBERSHIP_URL: 'https://script.google.test/macros/s/membership/exec',
  GAS_MAIL_SEND_SECRET: 'fake-mail-secret',
  GAS_MAIL_SEND_URL: 'https://script.google.test/macros/s/mail/exec',
  GOOGLE_CLIENT_ID: 'fake-client-id',
  GOOGLE_CLIENT_SECRET: 'fake-client-secret',
  INITIAL_ADMIN_EMAIL: 'marie.horakova@vednemesicnik.test',
  NODE_ENV: 'production',
  SESSION_SECRET: 'fake-session-secret',
  TOKEN_KEY: Buffer.alloc(32, 3).toString('base64'),
  ZADOSTI_ORIGIN: 'https://zadosti.vednemesicnik.test',
}

async function inTemporaryDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  let directory = await mkdtemp(join(tmpdir(), 'schuzky-'))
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
  let app = await createSchuzky(environment)
  try {
    await check((path) => app.fetch(new Request(new URL(path, 'http://localhost'))))
  } finally {
    await app.close()
  }
}

describe('createSchuzky', () => {
  it('creates the database at DATABASE_PATH and writes the migration journal', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'schuzky.sqlite')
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
      assert.equal((await fetch('/')).status, 303)

      let response = await fetch('/sign-in')
      let body = await response.text()

      assert.equal(response.status, 200)
      assert.match(body, /<link rel="stylesheet" href="\/assets\/ui\/public\/[^"]+"/)
      assert.match(body, /<title>Přihlášení · Schůzky<\/title>/)
      assert.equal((await fetch('/favicon.svg')).status, 200)
    })
  })

  it('serves the sign-in, its files and assets in production', async () => {
    /* Production fingerprints the assets, so their addresses come from the asset server. */
    let assets = await createAssets(PRODUCTION)
    let { scriptEntry, stylesheetHref } = assets
    await assets.close()

    await withApp(PRODUCTION, async (fetch) => {
      let home = await fetch('/')
      assert.equal(home.status, 303)
      assert.match(home.headers.get('Location') ?? '', /\/sign-in/)

      for (let path of ['/sign-in', '/favicon.svg', stylesheetHref, scriptEntry.href]) {
        let response = await fetch(path)
        assert.equal(response.status, 200, path)
      }
      assert.equal((await fetch('/anything')).status, 404)
    })
  })

  it('treats a missing NODE_ENV as production', async () => {
    /* Only production refuses to start without an administrator. */
    await assert.rejects(
      createSchuzky({ ...PRODUCTION, INITIAL_ADMIN_EMAIL: undefined, NODE_ENV: undefined }),
      /Správci nemají žádný účet a chybí INITIAL_ADMIN_EMAIL\./,
    )
  })

  it('refuses production without APP_ORIGIN before it opens the database', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'schuzky.sqlite')
      await assert.rejects(
        createSchuzky({ ...PRODUCTION, APP_ORIGIN: undefined, DATABASE_PATH: path }),
        /APP_ORIGIN/,
      )
      assert.equal(existsSync(path), false)
    })
  })

  it('refuses production with no administrator and no INITIAL_ADMIN_EMAIL', async () => {
    await assert.rejects(
      createSchuzky({ ...PRODUCTION, INITIAL_ADMIN_EMAIL: undefined }),
      /Správci nemají žádný účet a chybí INITIAL_ADMIN_EMAIL\./,
    )
  })

  it('refuses an INITIAL_ADMIN_EMAIL off the domain before it opens the database', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'schuzky.sqlite')
      await assert.rejects(
        createSchuzky({
          ...PRODUCTION,
          DATABASE_PATH: path,
          INITIAL_ADMIN_EMAIL: 'eva@external.test',
        }),
        /INITIAL_ADMIN_EMAIL/,
      )
      assert.equal(existsSync(path), false)
    })
  })

  it('refuses production without the membership service', async () => {
    await assert.rejects(
      createSchuzky({ ...PRODUCTION, GAS_GROUP_MEMBERSHIP_URL: undefined }),
      /GAS_GROUP_MEMBERSHIP_URL/,
    )
  })

  it('refuses production without the mail service of schuzky@', async () => {
    for (let name of ['GAS_MAIL_SEND_SECRET', 'GAS_MAIL_SEND_URL']) {
      await assert.rejects(createSchuzky({ ...PRODUCTION, [name]: undefined }), new RegExp(name))
    }
  })

  it('refuses production without the app’s account or the key of its token', async () => {
    for (let name of ['APP_ACCOUNT_EMAIL', 'TOKEN_KEY']) {
      await assert.rejects(createSchuzky({ ...PRODUCTION, [name]: undefined }), new RegExp(name))
    }
    await assert.rejects(createSchuzky({ ...PRODUCTION, TOKEN_KEY: 'c2hvcnQ=' }), /TOKEN_KEY/)
  })

  it('never runs the fake consent as production', async () => {
    await assert.rejects(
      createSchuzky(PRODUCTION, {
        fakeConsent: createFakeAccountConsent('schuzky.app@vednemesicnik.test'),
      }),
      /Falešný souhlas Googlu/,
    )
  })

  it('never runs the fake Google or the fake membership service as production', async () => {
    await assert.rejects(
      createSchuzky(PRODUCTION, { checkMembership: async () => ({ status: 'unavailable' }) }),
      /Falešná služba členství/,
    )
    let marie = {
      email: 'marie.horakova@vednemesicnik.test',
      hostedDomain: 'vednemesicnik.test',
      name: 'Marie Horáková',
    }
    await assert.rejects(
      createSchuzky(PRODUCTION, { fakeGoogle: createFakeGoogle(marie) }),
      /Falešné přihlášení Googlem/,
    )
  })

  it('refuses production without an address of Žádosti, or with one that is not https', async () => {
    for (let origin of [undefined, 'zadosti', 'http://zadosti.vednemesicnik.test']) {
      await assert.rejects(
        createSchuzky({ ...PRODUCTION, ZADOSTI_ORIGIN: origin }),
        /ZADOSTI_ORIGIN/,
      )
    }
  })

  it('refuses a short secret of Žádosti and starts without one', async () => {
    await assert.rejects(
      createSchuzky({ ...PRODUCTION, ZADOSTI_STATUS_SECRET: 'short' }),
      /ZADOSTI_STATUS_SECRET musí mít aspoň 32 znaků\./,
    )
    await withApp({ ...PRODUCTION, ZADOSTI_STATUS_SECRET: undefined }, async (fetch) => {
      assert.equal((await fetch('/sign-in')).status, 200)
    })
  })

  it('refuses a short secret of Portál', async () => {
    await assert.rejects(
      createSchuzky({ ...PRODUCTION, SOURCE_SECRET_PORTAL: 'short' }),
      /SOURCE_SECRET_PORTAL musí mít aspoň 32 znaků\./,
    )
  })

  it('never runs the fake Žádosti as production', async () => {
    await assert.rejects(
      createSchuzky(PRODUCTION, { askRequestStatus: async () => ({ kind: 'none' }) }),
      /Falešné Žádosti/,
    )
  })

  it('never makes a background job fail as production', async () => {
    await assert.rejects(
      createSchuzky(PRODUCTION, { failsJob: () => true }),
      /Úloha, která selže schválně/,
    )
  })

  it('never lists fake calendars as production', async () => {
    await assert.rejects(
      createSchuzky(PRODUCTION, { listCalendars: async () => ({ status: 'unavailable' }) }),
      /Falešný seznam kalendářů/,
    )
  })

  it('never runs the fake directory, the fake mail or a seeded allow-list as production', async () => {
    await assert.rejects(
      createSchuzky(PRODUCTION, {
        directory: createFakeDirectory(FAKE_DIRECTORY, 'vednemesicnik.test').directory,
      }),
      /Falešný adresář/,
    )
    await assert.rejects(
      createSchuzky(PRODUCTION, { sendNotice: createFakeNotices().send }),
      /Falešná pošta/,
    )
    await assert.rejects(
      createSchuzky(PRODUCTION, {
        invitableGroups: [{ email: 'web@vednemesicnik.test', name: 'Redakce webu' }],
      }),
      /Skupiny k pozvání/,
    )
  })

  it('refuses a form whose body is not UTF-8 without a 500 or a report', async () => {
    let reported: unknown[] = []
    let app = await createSchuzky(
      { DATABASE_PATH: ':memory:', NODE_ENV: 'test' },
      { reportError: (error) => reported.push(error) },
    )
    try {
      let response = await app.fetch(garbledForm('http://localhost/'))

      assert.equal(response.status, 303)
      assert.deepEqual(reported, [])
    } finally {
      await app.close()
    }
  })

  it('waits on closing for a group asked about, whose name the answer writes', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'schuzky.sqlite')
      let google = createFakeGoogle(JAKUB)
      let app = await createSchuzky(
        { ...ENVIRONMENT, DATABASE_PATH: path },
        {
          async checkMembership(_email, group) {
            if (group === 'vybor@vednemesicnik.test') {
              return { displayName: null, groupName: null, status: 'member' }
            }
            await new Promise((resolve) => setTimeout(resolve, 100))
            return { groupName: 'Redakční rada', status: 'not-member' }
          },
          fakeGoogle: google,
        },
      )
      let groups = new DatabaseSync(path)
      try {
        let add = groups.prepare(
          'INSERT INTO organiser_groups (id, email, name, added_at) VALUES (?, ?, NULL, ?)',
        )
        for (let name of ['vybor', 'redakcni-rada']) {
          add.run(newRowId(), `${name}@vednemesicnik.test`, '2026-12-21T10:00:00Z')
        }
        /* The first yes lets the sign-in go on, with the other group still asked about. */
        await browserOf(app, google).signIn(JAKUB)
        await app.close()
        let row = groups
          .prepare('SELECT name FROM organiser_groups WHERE email = ?')
          .get('redakcni-rada@vednemesicnik.test')
        assert.equal(row?.name, 'Redakční rada')
      } finally {
        groups.close()
        await app.close()
      }
    })
  })

  it('closes once, however often it is asked', async () => {
    let app = await createSchuzky({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
    let first = app.close()
    assert.equal(app.close(), first)
    await first
  })
})
