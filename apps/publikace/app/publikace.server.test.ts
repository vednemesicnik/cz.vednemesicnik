import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { FAKE_ENVELOPE_SECRET } from '@vednemesicnik/server-kit/fake-envelope-secret.ts'
import { PAGE_REQUEST, readErrorPage } from '@vednemesicnik/server-kit/fixtures/error-page.ts'
import { garbledForm } from '@vednemesicnik/server-kit/fixtures/garbled-form.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { signEnvelope } from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { describe, it } from 'remix/test'

import type { Environment } from './auth/environment.server.ts'
import { createPublikace } from './publikace.server.ts'

/** Every variable production requires, fictional, and none of the optional ones. */
function productionEnvironment(databasePath: string): Record<string, string> {
  return {
    ACTIVITY_LINK_SECRET: 'fake-activity-link-secret-of-the-test',
    APP_ORIGIN: 'https://publikace.vednemesicnik.test',
    ARTICLE_TEMPLATE_DOCUMENT_ID: 'fake-article-template',
    AUTHORIZED_DOMAIN: 'vednemesicnik.test',
    DATABASE_PATH: databasePath,
    DRIVE_ACCOUNT_EMAIL: 'publikace.app@vednemesicnik.test',
    DRIVE_TOKEN_KEY: Buffer.alloc(32, 5).toString('base64'),
    GAS_GROUP_MEMBERSHIP_SECRET: 'fake-membership-secret',
    GAS_GROUP_MEMBERSHIP_URL: 'https://membership.vednemesicnik.test/exec',
    GOOGLE_CLIENT_ID: 'fake-client',
    GOOGLE_CLIENT_SECRET: 'fake-secret',
    ISSUES_FOLDER_ID: 'fake-issues-folder',
    GAS_MAIL_SEND_SECRET: 'fake-mail-secret',
    GAS_MAIL_SEND_URL: 'https://mailer.vednemesicnik.test/exec',
    NODE_ENV: 'production',
    SCRIPT_JOB_ACCOUNT: 'publikace.app@vednemesicnik.test',
    SCRIPT_TOKEN_AUDIENCE: 'fake-audience',
    SESSION_SECRET: 'fake-session-secret',
  }
}

async function inTemporaryDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  let directory = await mkdtemp(join(tmpdir(), 'publikace-'))
  try {
    await run(directory)
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
}

describe('createPublikace', () => {
  it('refuses a production variable that is missing before it opens the database', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'publikace.sqlite')
      let { AUTHORIZED_DOMAIN: _missing, ...environment } = productionEnvironment(path)

      await assert.rejects(createPublikace(environment), {
        message: 'Chybí povinná proměnná prostředí AUTHORIZED_DOMAIN.',
      })
      assert.equal(existsSync(path), false)
    })
  })

  it('starts as production when NODE_ENV is missing, refusing the development fallbacks', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'publikace.sqlite')
      let { NODE_ENV: _mode, SESSION_SECRET: _secret, ...environment } = productionEnvironment(path)

      await assert.rejects(createPublikace(environment), {
        message: 'Chybí povinná proměnná prostředí SESSION_SECRET.',
      })
      assert.equal(existsSync(path), false)
    })
  })

  it('refuses an access list nobody could change, and closes the database it opened', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'publikace.sqlite')

      await assert.rejects(createPublikace(productionEnvironment(path)), {
        message: 'Přístup nemá žádný jmenovaný účet a chybí INITIAL_ADMIN_EMAIL.',
      })
      // SQLite removes the write-ahead log when the last connection to the file closes.
      assert.equal(existsSync(path), true)
      assert.equal(existsSync(`${path}-wal`), false)
    })
  })

  it('starts as production with the key of the activity question, and refuses to without one', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'publikace.sqlite')
      let { ACTIVITY_LINK_SECRET: secret, ...required } = productionEnvironment(path)
      let environment = { ...required, INITIAL_ADMIN_EMAIL: 'jakub.novak@vednemesicnik.test' }
      await assert.rejects(createPublikace(environment), {
        message: 'Chybí povinná proměnná prostředí ACTIVITY_LINK_SECRET.',
      })
      await assert.rejects(createPublikace({ ...environment, ACTIVITY_LINK_SECRET: 'short' }), {
        message: /ACTIVITY_LINK_SECRET/,
      })
      assert.equal(existsSync(path), false)

      let publikace = await createPublikace({ ...environment, ACTIVITY_LINK_SECRET: secret })
      await publikace.close()
    })
  })

  it('answers with no variables but its database, and leaves nothing running once closed', async (testContext) => {
    /* The record queue's interval is unref'd, so the process would not say it is still there. */
    let intervals = new Set<ReturnType<typeof setInterval>>()
    let realSetInterval = globalThis.setInterval
    let realClearInterval = globalThis.clearInterval
    testContext.mock.method(globalThis, 'setInterval', ((
      ...args: Parameters<typeof setInterval>
    ) => {
      let interval = realSetInterval(...args)
      intervals.add(interval)
      return interval
    }) as typeof setInterval)
    testContext.mock.method(globalThis, 'clearInterval', ((
      interval: ReturnType<typeof setInterval>,
    ) => {
      intervals.delete(interval)
      realClearInterval(interval)
    }) as typeof clearInterval)

    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'publikace.sqlite')
      let environment: Environment = { DATABASE_PATH: path, NODE_ENV: 'test' }

      let publikace = await createPublikace(environment)
      assert.ok(intervals.size > 0)
      try {
        let response = await publikace.fetch(new Request('http://localhost:44100/sign-in'))
        assert.equal(response.status, 200)
        assert.equal(existsSync(`${path}-wal`), true)
      } finally {
        await publikace.close()
      }

      assert.equal(existsSync(`${path}-wal`), false)
      assert.equal(intervals.size, 0)
      await publikace.close()
    })
  })

  it('starts a job whose time came while it was down', async (testContext) => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'publikace.sqlite')
      let environment: Environment = { DATABASE_PATH: path, NODE_ENV: 'test' }
      await (await createPublikace(environment)).close()
      let database = new DatabaseSync(path)
      database
        .prepare(
          `INSERT INTO job_runs (id, job, run_key, started_at, finished_at, interval_minutes, outcome)
            VALUES (?, 'proofreading-digest', 'yesterday', ?, ?, 1440, 'ok')`,
        )
        .run(newRowId(), '2026-12-13T06:00:10.000Z', '2026-12-13T06:00:11.000Z')

      /* 8:30 in Prague. */
      let morning = Temporal.Instant.from('2026-12-14T07:30:00Z')
      testContext.mock.method(Temporal.Now, 'instant', () => morning)
      let publikace = await createPublikace(environment)
      try {
        let latest = () =>
          database
            .prepare('SELECT started_at, outcome FROM job_runs ORDER BY started_at DESC')
            .get()
        while (
          latest()?.['outcome'] !== 'ok' ||
          latest()?.['started_at'] === '2026-12-13T06:00:10.000Z'
        ) {
          await new Promise((resolve) => setTimeout(resolve, 5))
        }
        assert.equal(latest()?.['started_at'], '2026-12-14T07:30:00.000Z')
      } finally {
        database.close()
        await publikace.close()
      }
    })
  })

  it('answers 500 for an error the router let through, and reports it to the host', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await inTemporaryDirectory(async (directory) => {
      let environment: Environment = {
        DATABASE_PATH: join(directory, 'publikace.sqlite'),
        NODE_ENV: 'test',
      }
      let reported: [unknown, string][] = []
      let publikace = await createPublikace(environment, {
        reportError: (error, area) => reported.push([error, area]),
      })
      /* A closed database makes a link's page throw past every controller. */
      await publikace.close()

      let response = await publikace.fetch(
        new Request('http://localhost:44100/l/FakeLinkKey1/article'),
      )

      assert.equal(response.status, 500)
      assert.equal(reported.length, 1)
      assert.ok(reported[0]?.[0] instanceof Error)
      assert.equal(reported[0]?.[1], 'request')

      let page = await readErrorPage(
        publikace.fetch(
          new Request('http://localhost:44100/l/FakeLinkKey1/article', { headers: PAGE_REQUEST }),
        ),
      )
      assert.equal(page.status, 500)
      assert.equal(page.title, 'Stránku se nepodařilo načíst · Publikace')
      assert.deepEqual(page.links, [{ href: '', label: 'Zkusit znovu' }])
    })
  })

  it('refuses a form whose body is not UTF-8 without a 500 or a report', async () => {
    await inTemporaryDirectory(async (directory) => {
      let environment: Environment = {
        DATABASE_PATH: join(directory, 'publikace.sqlite'),
        NODE_ENV: 'test',
      }
      let reported: unknown[] = []
      let publikace = await createPublikace(environment, {
        reportError: (error) => reported.push(error),
      })
      try {
        let response = await publikace.fetch(garbledForm('http://localhost:44100/'))

        assert.equal(response.status, 303)
        assert.deepEqual(reported, [])
      } finally {
        await publikace.close()
      }
    })
  })

  it('waits on closing for a group Portál asked about, whose name the answer writes', async (testContext) => {
    testContext.mock.method(globalThis, 'fetch', async () => {
      await new Promise((resolve) => setTimeout(resolve, 100))
      return Response.json({ groupName: 'Šéfredaktorstvo', isMember: true, ok: true })
    })
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'publikace.sqlite')
      let publikace = await createPublikace({
        AUTHORIZED_DOMAIN: 'vednemesicnik.test',
        DATABASE_PATH: path,
        GAS_GROUP_MEMBERSHIP_SECRET: 'fake-membership-secret',
        GAS_GROUP_MEMBERSHIP_URL: 'https://membership.vednemesicnik.test/exec',
        NODE_ENV: 'test',
        SOURCE_SECRET_PORTAL: FAKE_ENVELOPE_SECRET,
      })
      let groups = new DatabaseSync(path)
      try {
        groups
          .prepare('INSERT INTO access_groups (id, email, name, added_at) VALUES (?, ?, NULL, ?)')
          .run(newRowId(), 'sefredaktorstvo@vednemesicnik.test', '2026-12-21T10:00:00Z')
        let payload = JSON.stringify({ email: 'tomas.dvorak@vednemesicnik.test' })
        let answer = publikace.fetch(
          new Request('http://localhost:44100/api/v1/portal/waiting', {
            body: JSON.stringify(
              signEnvelope(FAKE_ENVELOPE_SECRET, payload, Math.floor(Date.now() / 1000)),
            ),
            method: 'POST',
          }),
        )
        await new Promise((resolve) => setTimeout(resolve, 30))
        await publikace.close()
        let row = groups.prepare('SELECT name FROM access_groups').get()
        assert.equal(row?.name, 'Šéfredaktorstvo')
        await answer
      } finally {
        groups.close()
        await publikace.close()
      }
    })
  })
})
