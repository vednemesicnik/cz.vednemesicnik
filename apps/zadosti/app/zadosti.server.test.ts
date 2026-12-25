import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { garbledForm } from '@vednemesicnik/server-kit/fixtures/garbled-form.ts'
import { describe, it } from 'remix/test'

import { createScanFiles } from './data/scan-files.server.ts'
import type { Environment } from './environment.server.ts'
import { createZadosti } from './zadosti.server.ts'
import { routes } from './routes.ts'

/** Every variable production requires, fictional. */
const PRODUCTION: Environment = {
  APP_ORIGIN: 'https://zadosti.vednemesicnik.test',
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  DATABASE_PATH: ':memory:',
  GAS_MAIL_SEND_SECRET: 'mail-secret',
  GAS_MAIL_SEND_URL: 'https://mail.vednemesicnik.test/exec',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
  ADMIN_EMAIL: 'marie.horakova@vednemesicnik.test',
  APP_ACCOUNT_EMAIL: 'zadosti.app@vednemesicnik.test',
  MEMBERSHIP_FOLDER_ID: 'membership-folder',
  MEMBERSHIP_SPREADSHEET_ID: 'membership-sheet',
  NODE_ENV: 'production',
  SESSION_SECRET: 'session-secret',
  TOKEN_KEY: Buffer.alloc(32, 'key').toString('base64'),
}

async function inTemporaryDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  let directory = await mkdtemp(join(tmpdir(), 'zadosti-'))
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
  let app = await createZadosti(environment)
  try {
    await check((path) => app.fetch(new Request(new URL(path, 'http://localhost'))))
  } finally {
    await app.close()
  }
}

describe('createZadosti', () => {
  it('creates the database at DATABASE_PATH and writes the migration journal', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'zadosti.sqlite')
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

  it('draws the form with the design system stylesheet outside production', async () => {
    await withApp({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' }, async (fetch) => {
      let response = await fetch(routes.form.account.index.href())
      let body = await response.text()

      assert.equal(response.status, 200)
      assert.match(body, /<link rel="stylesheet" href="\/assets\/ui\/public\/[^"]+"/)
      assert.match(body, /<title>Žádost o účet · Žádosti<\/title>/)
    })
  })

  it('serves the form, the sign-in, its files and assets in production', async () => {
    await withApp(PRODUCTION, async (fetch) => {
      let form = await fetch(routes.form.account.index.href())
      assert.equal(form.status, 200)
      let stylesheet = /<link rel="stylesheet" href="(\/assets\/ui\/public\/[^"]+)"/.exec(
        await form.text(),
      )?.[1]
      assert.ok(stylesheet)

      for (let path of ['/favicon.svg', stylesheet, routes.admin.signIn.href()]) {
        let response = await fetch(path)
        assert.equal(response.status, 200, path)
      }
      assert.equal((await fetch('/anything')).status, 404)
    })
  })

  it('sends a visitor who has not signed in from the administration to the sign-in in production', async () => {
    await withApp(PRODUCTION, async (fetch) => {
      for (let path of [routes.admin.requests.index.href(), routes.admin.settings.index.href()]) {
        let response = await fetch(path)
        assert.equal(response.status >= 300 && response.status < 400, true, path)
        assert.match(response.headers.get('Location') ?? '', /\/sign-in/, path)
      }
    })
  })

  it('answers the code step and the status API in production', async () => {
    let app = await createZadosti(PRODUCTION)
    try {
      /* With no request in the cookie, the code step goes back to the form. */
      let code = await app.fetch(
        new Request(new URL(routes.form.account.code.href(), 'http://localhost')),
      )
      assert.equal(code.status >= 300 && code.status < 400, true)

      /* A call no caller's secret signed is refused for its signature, not hidden. */
      let envelope = signEnvelope(
        'not-a-secret-of-any-caller-at-all-0000',
        JSON.stringify({ email: 'petr.maly@external.test' }),
        Math.floor(Date.now() / 1000),
      )
      let status = await app.fetch(
        new Request(new URL(routes.api.requestStatus.href(), 'http://localhost'), {
          body: JSON.stringify(envelope),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        }),
      )
      assert.equal(status.status, 401)
    } finally {
      await app.close()
    }
  })

  it('takes applications for membership in production once Settings give them a group', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'zadosti.sqlite')
      await withApp({ ...PRODUCTION, DATABASE_PATH: path }, async (fetch) => {
        let form = routes.form.membership.index.href()
        assert.equal((await fetch(form)).status, 404)

        let connection = new DatabaseSync(path)
        connection.exec(`INSERT INTO kind_groups (id, kind, group_email)
          VALUES ('group', 'membership', 'vedeni@vednemesicnik.test')`)
        connection.close()
        assert.equal((await fetch(form)).status, 200)
      })
    })
  })

  it('knows where Google returns with its account in production', async () => {
    await withApp(PRODUCTION, async (fetch) => {
      let response = await fetch(routes.admin.settings.account.callback.href())
      assert.equal(response.status >= 300 && response.status < 400, true)
      assert.match(response.headers.get('Location') ?? '', /\/sign-in/)
    })
  })

  it('treats a missing NODE_ENV as production', async () => {
    await assert.rejects(
      createZadosti({ ...PRODUCTION, NODE_ENV: undefined, ADMIN_EMAIL: '' }),
      /ADMIN_EMAIL/,
    )
  })

  it("refuses production without the sign-in, the mail or the account's variables", async () => {
    for (let name of [
      'APP_ACCOUNT_EMAIL',
      'APP_ORIGIN',
      'AUTHORIZED_DOMAIN',
      'GAS_MAIL_SEND_SECRET',
      'GAS_MAIL_SEND_URL',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'MEMBERSHIP_FOLDER_ID',
      'MEMBERSHIP_SPREADSHEET_ID',
      'SESSION_SECRET',
      'TOKEN_KEY',
    ]) {
      await assert.rejects(createZadosti({ ...PRODUCTION, [name]: '' }), new RegExp(name), name)
    }
  })

  it('refuses an administrator off the domain', async () => {
    await assert.rejects(
      createZadosti({ ...PRODUCTION, ADMIN_EMAIL: 'marie.horakova@external.test' }),
      /ADMIN_EMAIL/,
    )
  })

  it('refuses production with nobody to sign in', async () => {
    await assert.rejects(createZadosti({ ...PRODUCTION, ADMIN_EMAIL: '' }), /ADMIN_EMAIL/)
    await assert.rejects(createZadosti({ ...PRODUCTION, ADMIN_EMAIL: '   ' }), /ADMIN_EMAIL/)
  })

  it('refuses an administrator that is not one address', async () => {
    for (let value of [
      'marie.horakova',
      'marie@horakova@vednemesicnik.test',
      'marie.horakova@',
      'marie.horakova@vednemesicnik',
      'marie horakova@vednemesicnik.test',
    ]) {
      await assert.rejects(
        createZadosti({ ...PRODUCTION, ADMIN_EMAIL: value }),
        /jedna e-mailová adresa/,
        value,
      )
    }
  })

  it('refuses a fake Google in production', async () => {
    await assert.rejects(
      createZadosti(PRODUCTION, {
        fakeGoogle: { answer: () => new Error('never'), silentAnswer: () => 'login_required' },
      }),
      /Falešné/,
    )
  })

  it('refuses a fake mail service in production', async () => {
    await assert.rejects(
      createZadosti(PRODUCTION, { mailer: async () => ({ ok: true }) }),
      /Falešná pošta/,
    )
  })

  it('refuses a fake membership script in production', async () => {
    await assert.rejects(
      createZadosti(PRODUCTION, { membership: async () => ({ status: 'unavailable' }) }),
      /Falešné členství/,
    )
  })

  it('refuses a fake folder of declarations in production', async () => {
    let scanFiles = createScanFiles(':memory:')
    try {
      await assert.rejects(createZadosti(PRODUCTION, { scanFiles }), /úložiště prohlášení/)
    } finally {
      scanFiles.close()
    }
  })

  it("refuses kinds of request other than the code's in production", async () => {
    await assert.rejects(createZadosti(PRODUCTION, { kinds: [] }), /Jiné druhy žádostí/)
  })

  it('refuses a form whose body is not UTF-8 without a 500 or a report', async () => {
    let reported: unknown[] = []
    let app = await createZadosti(
      { DATABASE_PATH: ':memory:', NODE_ENV: 'test' },
      { reportError: (error) => reported.push(error) },
    )
    try {
      let response = await app.fetch(
        garbledForm(`http://localhost${routes.form.account.index.href()}`),
      )

      assert.equal(response.status, 303)
      assert.deepEqual(reported, [])
    } finally {
      await app.close()
    }
  })

  it('closes once, however often it is asked', async () => {
    let app = await createZadosti({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
    let first = app.close()
    assert.equal(app.close(), first)
    await first
  })
})
