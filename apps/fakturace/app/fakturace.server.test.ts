import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { createJobRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { createFakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createFakeMembership } from '@vednemesicnik/server-kit/sign-in/fake-group-membership.server.ts'
import type { Database } from 'remix/data-table'
import { describe, it } from 'remix/test'

import { createAssets } from './assets.ts'
import { createInvoiceRepository } from './data/invoice-repository.server.ts'
import { createSignatureStore } from './data/signatures.server.ts'
import { today } from './domain/dates.ts'
import type { Environment } from './environment.server.ts'
import { createFakturace, type FakturaceFakes } from './fakturace.server.ts'
import { createFakeAccountConsent } from './fake-account-consent.server.ts'
import { FAKE_ACCOUNTS, FAKE_GROUPS } from './fake-people.ts'
import { createFakeGasServices } from './gas/fake-services.server.ts'
import { type JobKey, JOBS } from './jobs/jobs.ts'
import { createFakeRegistry } from './registry/fake-registry.server.ts'
import { routes } from './routes.ts'
import { startTestApp } from './test-app.server.ts'

const SERVICES = ['GROUP_MEMBERSHIP', 'INVOICE_PDF', 'MAIL_SEND']

/** Every variable production requires, fictional. */
const PRODUCTION: Environment = {
  APP_ACCOUNT_EMAIL: 'fakturace.app@vednemesicnik.test',
  APP_ORIGIN: 'https://fakturace.vednemesicnik.test',
  AUTHORIZED_DOMAIN: 'vednemesicnik.test',
  INITIAL_ADMIN_EMAIL: FAKE_ACCOUNTS.editor.email,
  DATABASE_PATH: ':memory:',
  GOOGLE_CLIENT_ID: 'fake-client-id',
  GOOGLE_CLIENT_SECRET: 'fake-client-secret',
  NODE_ENV: 'production',
  SESSION_SECRET: 'fake-session-secret',
  TOKEN_KEY: Buffer.alloc(32, 7).toString('base64'),
  ...Object.fromEntries(
    SERVICES.flatMap((service) => [
      [`GAS_${service}_SECRET`, `fake-secret-of-${service}`],
      [`GAS_${service}_URL`, `https://script.google.test/macros/s/${service}/exec`],
    ]),
  ),
}

async function inTemporaryDirectory(run: (directory: string) => Promise<void>): Promise<void> {
  let directory = await mkdtemp(join(tmpdir(), 'fakturace-'))
  try {
    await run(directory)
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
}

describe('createFakturace in production', () => {
  it('answers a bare 404 on every path, and starts no work of its own', async (testContext) => {
    let asked = testContext.mock.method(globalThis, 'fetch', async () => {
      throw new Error('nothing may be asked behind the release gate')
    })
    /* Production fingerprints the assets, so their addresses come from the asset server. */
    let assets = await createAssets(PRODUCTION)
    let { scriptEntry, stylesheetHref } = assets
    await assets.close()

    let app = await createFakturace(PRODUCTION)
    try {
      for (let path of [
        routes.home.href(),
        routes.auth.signIn.href(),
        routes.auth.google.start.href(),
        routes.invoices.index.href(),
        routes.settings.index.href(),
        '/favicon.ico',
        '/vdm-square-logo.png',
        stylesheetHref,
        scriptEntry.href,
        '/anything',
      ]) {
        let response = await app.fetch(new Request(new URL(path, PRODUCTION.APP_ORIGIN)))
        assert.equal(response.status, 404, path)
        assert.equal(await response.text(), 'Not Found', path)
        assert.equal(response.headers.get('Set-Cookie'), null, path)
      }
      // Long enough for work of the app's own to have asked a service.
      await new Promise((resolve) => setTimeout(resolve, 50))
    } finally {
      await app.close()
    }

    assert.equal(asked.mock.calls.length, 0)
  })

  /* A job that never ran waits for its time, so what the gate is there for shows only over a
     database whose last run is old and whose standing order is due. */
  it('leaves a due standing order alone, which the same app elsewhere issues', async (testContext) => {
    testContext.mock.method(globalThis, 'fetch', async () => {
      throw new Error('nothing may be asked behind the release gate')
    })
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'fakturace.sqlite')
      let elsewhere = { DATABASE_PATH: path, NODE_ENV: 'test' }

      /** What a query over the closed app's file answers with. */
      function read(statement: string) {
        let connection = new DatabaseSync(path)
        try {
          return connection.prepare(statement).all()
        } finally {
          connection.close()
        }
      }
      async function runBriefly(environment: Environment, fakes: FakturaceFakes = {}) {
        let app = await createFakturace(environment, fakes)
        await new Promise((resolve) => setTimeout(resolve, 50))
        await app.close()
        return read('SELECT id FROM invoices').length
      }

      await runBriefly(elsewhere, { fakeServices: createFakeGasServices() })
      read('UPDATE recurrence_plans SET last_issued_on = NULL')
      read(`INSERT INTO job_runs (id, job, started_at, finished_at, interval_minutes, outcome, run_key)
        VALUES ('r1', 'standing-orders', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:01.000Z', 60, 'ok', 'k1')`)
      let before = read('SELECT id FROM invoices').length

      assert.equal(await runBriefly({ ...PRODUCTION, DATABASE_PATH: path }), before)
      let issued = await runBriefly(elsewhere, { fakeServices: createFakeGasServices() })
      assert.ok(issued > before, 'the made-up standing order was not due')
    })
  })

  it('names the variable it misses before it opens the database', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'fakturace.sqlite')
      let required = Object.keys(PRODUCTION).filter(
        (name) => !['DATABASE_PATH', 'INITIAL_ADMIN_EMAIL', 'NODE_ENV'].includes(name),
      )

      for (let name of required) {
        await assert.rejects(
          createFakturace({ ...PRODUCTION, DATABASE_PATH: path, [name]: undefined }),
          new RegExp(name),
          name,
        )
      }

      assert.equal(existsSync(path), false)
    })
  })

  /* A whole address holds slashes, and no request to Google would be about this sheet. */
  it('refuses an address in place of the ID of the accountant’s sheet', async () => {
    let address = 'https://docs.google.test/spreadsheets/d/a-sheet/edit'
    await assert.rejects(
      createFakturace({ ...PRODUCTION, ACCOUNTING_SPREADSHEET_ID: address }),
      /ACCOUNTING_SPREADSHEET_ID/,
    )
  })

  it('needs its first administrator only until somebody administers', async () => {
    await inTemporaryDirectory(async (directory) => {
      let environment = { ...PRODUCTION, DATABASE_PATH: join(directory, 'fakturace.sqlite') }
      let withoutOne = { ...environment, INITIAL_ADMIN_EMAIL: undefined }

      await assert.rejects(createFakturace(withoutOne), /INITIAL_ADMIN_EMAIL/)
      await (await createFakturace(environment)).close()
      await (await createFakturace(withoutOne)).close()
    })
  })

  it('refuses a first administrator outside the domain before it opens the database', async () => {
    await inTemporaryDirectory(async (directory) => {
      let path = join(directory, 'fakturace.sqlite')
      let outside = { ...PRODUCTION, DATABASE_PATH: path, INITIAL_ADMIN_EMAIL: 'eva@external.test' }

      await assert.rejects(createFakturace(outside), /INITIAL_ADMIN_EMAIL/)
      assert.equal(existsSync(path), false)
    })
  })

  it('takes a missing NODE_ENV for production', async () => {
    await assert.rejects(
      createFakturace({ ...PRODUCTION, AUTHORIZED_DOMAIN: undefined, NODE_ENV: undefined }),
      /AUTHORIZED_DOMAIN/,
    )
  })

  it('takes no fake', async () => {
    let fakes: FakturaceFakes = {
      checkMembership: createFakeMembership(FAKE_GROUPS).check,
      failsJob: () => true,
      fakeConsent: createFakeAccountConsent('fakturace.app@vednemesicnik.test'),
      fakeGoogle: createFakeGoogle(FAKE_ACCOUNTS.editor),
      fakeRegistry: createFakeRegistry(),
      fakeServices: createFakeGasServices(),
      lendDatabase: () => {},
    }

    for (let [name, fake] of Object.entries(fakes)) {
      await assert.rejects(createFakturace(PRODUCTION, { [name]: fake }), /produkc/, name)
    }
  })
})

describe('createFakturace elsewhere', () => {
  it('starts without a single variable, and lets nobody in', async () => {
    let app = await createFakturace({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })
    try {
      let signIn = await app.fetch(new Request(`http://localhost${routes.auth.signIn.href()}`))
      assert.equal(signIn.status, 200)
      let invoices = await app.fetch(new Request(`http://localhost${routes.invoices.index.href()}`))
      assert.equal(invoices.status, 303)
    } finally {
      await app.close()
    }
  })

  it('closes once, however often it is asked to', async () => {
    let app = await createFakturace({ DATABASE_PATH: ':memory:', NODE_ENV: 'test' })

    let first = app.close()
    assert.equal(app.close(), first)
    await first
  })

  /** How each job ends when it is run once, and why one failed. */
  async function outcomesOf(fakes: FakturaceFakes) {
    let database: Database | undefined
    let app = await createFakturace(
      { DATABASE_PATH: ':memory:', NODE_ENV: 'test' },
      {
        ...fakes,
        lendDatabase: (lent) => {
          database = lent
        },
      },
    )
    try {
      let runs = createJobRunStore(database!, { newId: newRowId })
      let outcomes: Partial<Record<JobKey, string>> = {}
      for (let { key } of JOBS) {
        await app.runJob(key)
        let run = await runs.latest(key)
        outcomes[key] = run?.outcome === 'ok' ? 'ok' : (run?.error ?? '')
      }
      return outcomes
    } finally {
      await app.close()
    }
  }

  it('runs each background job, and fails the one it is told to', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let outcomes = await outcomesOf({
      failsJob: (job) => job === 'session-sweep',
      fakeServices: createFakeGasServices(),
    })

    assert.equal(outcomes['standing-orders'], 'ok')
    assert.equal(outcomes.bounces, 'ok')
    assert.notEqual(outcomes['session-sweep'], 'ok')
  })

  it('fails the jobs that are not set up by the name of what is missing', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    let outcomes = await outcomesOf({
      fakeServices: { ...createFakeGasServices(), bounces: null },
    })

    assert.match(outcomes.accounting ?? '', /ACCOUNTING_SPREADSHEET_ID/)
    assert.match(outcomes.bounces ?? '', /GAS_MAIL_BOUNCES_URL/)
    assert.equal(outcomes['standing-orders'], 'ok')
  })
})

/*
 * The router the app itself builds, since every other test of a controller builds one of its own:
 * a loader missing from it would show up nowhere else.
 */
describe("the app's own router", () => {
  it('loads the signatures: a new PDF carries the one the invoice was issued with', async () => {
    let app = await startTestApp()
    try {
      let browser = app.browser()
      await browser.signIn(FAKE_ACCOUNTS.editor)
      let repository = createInvoiceRepository(app.database())
      let image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7])
      let person = await repository.findPersonByEmail(FAKE_ACCOUNTS.editor.email)
      let key = await createSignatureStore(app.database()).store(image)
      await repository.savePersonSignature(person!.id, { fileName: 'podpis.png', key })
      let draft = (await repository.listInvoices(today().year)).find(
        ({ number }) => number === null,
      )
      assert.ok(draft, 'the made-up invoices no longer hold a draft')

      let token = await browser.csrfToken(routes.signature.index.href())
      let issued = await browser.post(routes.invoices.issue.href({ id: draft.id }), {
        _csrf: token,
      })

      assert.equal(issued.status, 303)
      let { number } = (await repository.getInvoice(draft.id))!
      let filed = app.services.documents.get(`${number}.html`)?.bytes.toString('utf8') ?? ''
      assert.ok(filed.includes(`data:image/png;base64,${Buffer.from(image).toString('base64')}`))

      let shown = await browser.get(routes.signature.image.href({ key }))
      assert.equal(shown.status, 200)
    } finally {
      await app.close()
    }
  })
})

/* The host hands every app its own record; `process.env` would be the host's, with every secret. */
describe('the configuration', () => {
  it('comes from the record alone: nothing under app/ reads process.env', () => {
    let root = fileURLToPath(new URL('.', import.meta.url))
    let readers = readdirSync(root, { encoding: 'utf8', recursive: true })
      .filter((path) => /\.tsx?$/.test(path) && !/\.test\.(e2e\.)?tsx?$/.test(path))
      .filter((path) => {
        let code = readFileSync(join(root, path), 'utf8').replaceAll(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')
        return /process\s*\.\s*env|process\[/.test(code)
      })

    assert.deepEqual(readers, [])
  })
})
