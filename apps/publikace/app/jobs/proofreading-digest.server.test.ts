import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  createJobRunner,
  type JobRunner,
} from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { ignoreErrors, type ReportError } from '@vednemesicnik/server-kit/report.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { appOrigin } from '../auth/environment.server.ts'
import { type ArticleStore, createArticleStore } from '../data/articles.server.ts'
import { createJobRunStore, type JobRunStore } from '../data/job-runs.server.ts'
import { createProofreadersStore } from '../data/proofreaders.server.ts'
import { APP_JOBS, type AppJobKey } from '../domain/jobs.ts'
import {
  type DigestRun,
  PROOFREADING_DIGEST_JOB,
  readDigestRun,
} from '../domain/proofreading-digest.ts'
import {
  createTestApp,
  JOB_TOKEN,
  seedArticle,
  seedIssue,
  TEST_ENVIRONMENT,
  type TestApp,
} from '../test-app.server.ts'
import { createProofreadingDigest } from './proofreading-digest.server.ts'

const MARIE = { email: 'marie@vednemesicnik.test', name: 'Marie Horáková' }
const PROOFREADERS = 'korektori@vednemesicnik.test'

/* The afternoon before the mornings below; 7:00 in Prague is 6:00 UTC. */
const HANDED_OVER_AT = Temporal.Instant.from('2026-12-13T14:00:00Z')

let app: TestApp
let articles: ArticleStore
let runs: JobRunStore
let clock: Temporal.Instant

/** The app's own jobs on a clock the test sets, as a process started at that moment has them. */
function runnerAt(
  moment: string,
  {
    reportError = ignoreErrors,
    store = articles,
  }: { reportError?: ReportError; store?: ArticleStore } = {},
): JobRunner<AppJobKey> {
  clock = Temporal.Instant.from(moment)
  let now = () => clock
  let mailer = async (message: (typeof app.mail)[number]) => {
    app.mail.push(message)
    return isMailFailing ? { error: 'timeout', ok: false as const } : { ok: true as const }
  }
  return createJobRunner({
    jobs: APP_JOBS.filter(({ key }) => key === PROOFREADING_DIGEST_JOB),
    now,
    reportError,
    runs,
    work: {
      'activity-check': async () => undefined,
      'artwork-replies': async () => undefined,
      'article-comments': async () => undefined,
      'print-handoff': async () => undefined,
      [PROOFREADING_DIGEST_JOB]: createProofreadingDigest({
        articles: store,
        mailer,
        now,
        origin: appOrigin(TEST_ENVIRONMENT),
        proofreaders: createProofreadersStore(app.database),
        reportError,
        runs,
      }),
    },
  })
}

let isMailFailing = false

/** What an app started at that moment does on its first look at the clock; `null` when nothing. */
async function lookAt(moment: string): Promise<DigestRun | null> {
  let before = (await runs.latestRuns(PROOFREADING_DIGEST_JOB, 100)).length
  let runner = runnerAt(moment)
  await runner.runDue()
  await runner.stop()
  let after = await runs.latestRuns(PROOFREADING_DIGEST_JOB, 100)
  return after.length === before ? null : readDigestRun(after[0]?.summary ?? null)
}

/** One run now, as the schedule makes it, and what came of it. */
async function run(moment: string): Promise<DigestRun | null> {
  await runnerAt(moment).runScheduled(PROOFREADING_DIGEST_JOB)
  return readDigestRun((await runs.latest(PROOFREADING_DIGEST_JOB))?.summary ?? null)
}

/** A run of the day before, so the schedule knows the job; it had nothing to tell. */
async function ranAt(moment: string, { isFinished = true } = {}): Promise<void> {
  let at = Temporal.Instant.from(moment)
  let job = PROOFREADING_DIGEST_JOB
  await runs.start({ at, intervalMinutes: 1440, job, runKey: moment })
  if (!isFinished) return
  await runs.finish(job, moment, { at, error: null, outcome: 'ok', summary: '{"kind":"nothing"}' })
}

async function handOver(name: string): Promise<string> {
  let { articleId } = await seedArticle(app, issueId, name)
  await articles.handOver(articleId, MARIE, HANDED_OVER_AT)
  return articleId
}

async function saveAddress(): Promise<void> {
  await createProofreadersStore(app.database).save(PROOFREADERS, MARIE.email, HANDED_OVER_AT)
}

let issueId: string

describe('the proofreaders’ digest', () => {
  beforeEach(async () => {
    app = await createTestApp()
    articles = createArticleStore(app.database)
    runs = createJobRunStore(app.database)
    issueId = await seedIssue(app)
    isMailFailing = false
  })

  afterEach(async () => {
    await app.close()
  })

  it('goes once in the morning, is recorded, and does not go the next one', async () => {
    await saveAddress()
    await handOver('Kavárna v knihovně: rok poté')
    await ranAt('2026-12-13T06:00:10Z')
    assert.equal(await lookAt('2026-12-14T05:59:50Z'), null)
    assert.deepEqual(await lookAt('2026-12-14T06:00:50Z'), {
      cancelled: 0,
      handedOver: 1,
      kind: 'sent',
      waiting: 0,
    })
    assert.equal(await lookAt('2026-12-14T06:01:50Z'), null)
    assert.equal(app.mail.length, 1)
    assert.equal(app.mail[0]?.to, PROOFREADERS)
    assert.equal(app.mail[0]?.subject, 'Ke korektuře – 14. 12. 2026')
    assert.ok(app.mail[0]?.htmlBody.includes('Kavárna v knihovně: rok poté'))
    let latest = await runs.latest(PROOFREADING_DIGEST_JOB)
    assert.equal(latest?.outcome, 'ok')
    assert.equal(latest?.startedBy, null)

    assert.deepEqual(await lookAt('2026-12-15T06:00:50Z'), { kind: 'nothing' })
    assert.equal(app.mail.length, 1)
  })

  it('makes up for a morning the app was down, once, and only until noon', async () => {
    await saveAddress()
    await handOver('Kavárna v knihovně: rok poté')
    await ranAt('2026-12-13T06:00:10Z')
    assert.equal(await lookAt('2026-12-14T11:00:01Z'), null)
    assert.equal((await lookAt('2026-12-15T10:59:00Z'))?.kind, 'sent')
    assert.equal(await lookAt('2026-12-15T11:00:00Z'), null)
    assert.equal(app.mail.length, 1)
  })

  it('takes the run the script’s trigger made that morning for the day’s own', async () => {
    await saveAddress()
    await handOver('Kavárna v knihovně: rok poté')
    await ranAt('2026-12-14T06:34:00Z')
    assert.equal(await lookAt('2026-12-14T07:00:00Z'), null)
    assert.equal(app.mail.length, 0)
  })

  it('repeats a run its process died in, under the key of the e-mail that went', async () => {
    await saveAddress()
    await handOver('Kavárna v knihovně: rok poté')
    /* The first process sent the e-mail and died before it could write anything down. */
    let died: ArticleStore = { ...articles, markAnnounced: () => new Promise(() => {}) }
    void runnerAt('2026-12-14T06:00:10Z', { store: died }).runScheduled(PROOFREADING_DIGEST_JOB)
    while (app.mail.length === 0) await new Promise((resolve) => setTimeout(resolve, 1))
    assert.equal(await lookAt('2026-12-14T06:15:00Z'), null)
    assert.equal((await lookAt('2026-12-14T06:15:10Z'))?.kind, 'sent')
    assert.equal(app.mail.length, 2)
    assert.equal(app.mail[0]?.idempotencyKey, app.mail[1]?.idempotencyKey)
  })

  it('sends only what is new after a run by hand the same day', async () => {
    await saveAddress()
    await handOver('Kavárna v knihovně: rok poté')
    await ranAt('2026-12-13T06:00:10Z')
    let runner = runnerAt('2026-12-14T05:30:00Z')
    await runner.runNow(PROOFREADING_DIGEST_JOB, MARIE)
    await runner.stop()
    assert.equal(app.mail.length, 1)
    assert.equal((await runs.latest(PROOFREADING_DIGEST_JOB))?.startedBy?.name, MARIE.name)
    assert.deepEqual(await lookAt('2026-12-14T06:00:10Z'), { kind: 'nothing' })
    assert.equal(app.mail.length, 1)
  })

  it('tells of a cancelled handover the proofreaders had heard of, beside what waits', async () => {
    await saveAddress()
    let cancelled = await handOver('Kavárna v knihovně: rok poté')
    await handOver('Zahrada na střeše tělocvičny')
    await run('2026-12-14T06:00:00Z')
    await articles.cancelHandover(cancelled, clock)

    assert.deepEqual(await run('2026-12-15T06:00:00Z'), {
      cancelled: 1,
      handedOver: 0,
      kind: 'sent',
      waiting: 1,
    })
    let body = app.mail[1]?.htmlBody ?? ''
    assert.ok(body.includes('Zrušená předání'))
    assert.ok(body.includes('Stále čekají na korekturu'))
    assert.ok(!body.includes('Nově předané'))
    assert.deepEqual(await run('2026-12-16T06:00:00Z'), { kind: 'nothing' })
  })

  it('marks nothing told when the Mailer does not confirm, and retries under the same key', async () => {
    await saveAddress()
    await handOver('Kavárna v knihovně: rok poté')
    isMailFailing = true
    assert.deepEqual(await run('2026-12-14T06:00:00Z'), { after: null, kind: 'unconfirmed' })
    let latest = await runs.latest(PROOFREADING_DIGEST_JOB)
    assert.equal(latest?.outcome, 'failed')
    assert.equal(latest?.error, 'timeout')

    isMailFailing = false
    assert.equal((await run('2026-12-15T06:00:00Z'))?.kind, 'sent')
    assert.equal(app.mail.length, 2)
    assert.equal(app.mail[0]?.idempotencyKey, app.mail[1]?.idempotencyKey)
  })

  it('retries under the same key though the run of the digest before it is deleted meanwhile', async () => {
    await saveAddress()
    await handOver('Kavárna v knihovně: rok poté')
    await run('2026-11-14T06:00:00Z')
    await handOver('Zahrada na střeše tělocvičny')
    isMailFailing = true
    let after = '2026-11-14T06:00:00Z'
    assert.deepEqual(await run('2026-12-14T06:00:10Z'), { after, kind: 'unconfirmed' })
    assert.equal((await runs.latestRuns(PROOFREADING_DIGEST_JOB, 10)).length, 1)

    assert.deepEqual(await run('2026-12-14T06:05:00Z'), { after, kind: 'unconfirmed' })
    isMailFailing = false
    assert.equal((await run('2026-12-14T06:10:00Z'))?.kind, 'sent')
    let keys = app.mail.map((message) => message.idempotencyKey)
    assert.equal(keys.length, 4)
    assert.equal(new Set(keys).size, 2)
    assert.equal(new Set(keys.slice(1)).size, 1)
  })

  it('says a digest that broke midway was not confirmed, and reports why', async (testContext) => {
    testContext.mock.method(console, 'error', () => {})
    await saveAddress()
    await handOver('Kavárna v knihovně: rok poté')
    let errors: unknown[] = []
    let broken: ArticleStore = {
      ...articles,
      markAnnounced: () => Promise.reject(new Error('disk I/O error')),
    }
    let runner = runnerAt('2026-12-14T06:00:00Z', {
      reportError: (error) => errors.push(error),
      store: broken,
    })
    await runner.runScheduled(PROOFREADING_DIGEST_JOB)
    let latest = await runs.latest(PROOFREADING_DIGEST_JOB)
    assert.deepEqual(readDigestRun(latest?.summary ?? null), {
      after: null,
      kind: 'unconfirmed',
    })
    assert.equal(latest?.outcome, 'failed')
    assert.equal(latest?.error, 'disk I/O error')
    assert.equal(errors.length, 1)
  })

  it('sends nothing without an address, records why, and the handover stands', async () => {
    let articleId = await handOver('Kavárna v knihovně: rok poté')
    assert.deepEqual(await run('2026-12-14T06:00:00Z'), { kind: 'no-address' })
    assert.equal(app.mail.length, 0)
    assert.equal((await runs.latest(PROOFREADING_DIGEST_JOB))?.outcome, 'failed')
    assert.notEqual((await articles.findById(articleId))?.handover, null)
  })

  it('is fine without an address when there is nothing to send', async () => {
    assert.deepEqual(await run('2026-12-14T06:00:00Z'), { kind: 'nothing' })
    assert.equal((await runs.latest(PROOFREADING_DIGEST_JOB))?.outcome, 'ok')
  })

  it('answers nothing on the path the script called, with its token too', async () => {
    let response = await app.fetch(
      new Request(new URL('/api/v1/proofreading-digest/run', appOrigin(TEST_ENVIRONMENT)), {
        body: JSON.stringify({ intervalMinutes: 1440 }),
        headers: { Authorization: `Bearer ${JOB_TOKEN}`, 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    assert.equal(response.status, 404)
    assert.equal(await runs.latest(PROOFREADING_DIGEST_JOB), null)
  })
})
