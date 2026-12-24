import * as assert from '@vednemesicnik/server-kit/assert.ts'
import {
  createJobRunner,
  type JobRunner,
} from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import type { MailMessage } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { ignoreErrors } from '@vednemesicnik/server-kit/report.ts'
import { afterEach, beforeEach, describe, it } from 'remix/test'

import { createArticleCommentsStore } from '../data/article-comments.server.ts'
import { createJobRunStore, type JobRunStore } from '../data/job-runs.server.ts'
import { articles, commentDigests, issues, jobRuns } from '../data/schema.generated.ts'
import {
  ARTICLE_COMMENTS_JOB,
  type CommentDigestRun,
  readCommentDigestRun,
} from '../domain/article-comments.ts'
import { hashSuggestionId } from '../domain/comment-news.ts'
import { APP_JOBS, type AppJobKey } from '../domain/jobs.ts'
import { stamp } from '../domain/time.ts'
import type { DriveAccessToken } from '../drive/access-token.server.ts'
import { createDocComments } from '../drive/doc-comments.server.ts'
import { createTestApp, seedArticle, seedIssue, type TestApp } from '../test-app.server.ts'
import { createCommentDigest } from './comment-digest.server.ts'

const TEREZA = { email: 'tereza.vlkova@external.test', name: 'Tereza Vlková' }
const JAN = { email: 'jan.novotny@external.test', name: 'Jan Novotný' }
const LUCIE = { email: 'lucie.kralova@external.test', name: 'Lucie Králová' }

/* 9:00 and 12:00 in Prague. */
const NINE = '2026-12-14T08:00:10Z'
const NOON = '2026-12-14T11:00:10Z'
/* When the seeded articles were made, and when the comments below are written. */
const MADE_AT = Temporal.Instant.from('2026-12-14T06:00:00Z')
const WRITTEN_AT = Temporal.Instant.from('2026-12-14T07:00:00Z')

let app: TestApp
let runs: JobRunStore
let issueId: string
let clock: Temporal.Instant
/** The addresses the mail service does not confirm, and why. */
let failing: Map<string, 'invalid_recipient' | 'timeout'>
/** The Docs Google gives no answer about. */
let unreadable: Set<string>
/** What each e-mail does to the clock, for a run that takes long. */
let sendingTakes: Temporal.Duration
let readingTakes: Temporal.Duration
let access: DriveAccessToken
let tokens: number

function runnerAt(moment: string): JobRunner<AppJobKey> {
  clock = Temporal.Instant.from(moment)
  let now = () => clock
  return createJobRunner({
    jobs: APP_JOBS.filter(({ key }) => key === ARTICLE_COMMENTS_JOB),
    now,
    reportError: ignoreErrors,
    runs,
    work: {
      'activity-check': async () => undefined,
      'approval-send': async () => undefined,
      'artwork-replies': async () => undefined,
      [ARTICLE_COMMENTS_JOB]: createCommentDigest({
        comments: createArticleCommentsStore(app.database),
        docComments: (accessToken) =>
          createDocComments({
            accessToken,
            fetch: (input, init) => {
              if (String(input).includes('/documents/')) clock = clock.add(readingTakes)
              if ([...unreadable].some((docId) => String(input).includes(docId))) {
                return Promise.resolve(new Response(null, { status: 404 }))
              }
              return app.drive.fetch(input, init)
            },
          }),
        async mailer(message) {
          app.mail.push(message)
          clock = clock.add(sendingTakes)
          let error = failing.get(message.to)
          return error === undefined ? { ok: true } : { error, ok: false }
        },
        now,
        async token() {
          tokens += 1
          return access
        },
      }),
      'print-handoff': async () => undefined,
      'proofreading-digest': async () => undefined,
    },
  })
}

type Outcome = { error: string | null; mail: MailMessage[]; summary: CommentDigestRun | null }

/** One run as the schedule makes it, and what came of it. */
async function run(moment: string): Promise<Outcome> {
  let before = app.mail.length
  await runnerAt(moment).runScheduled(ARTICLE_COMMENTS_JOB)
  let latest = await runs.latest(ARTICLE_COMMENTS_JOB)
  return {
    error: latest?.error ?? null,
    mail: app.mail.slice(before),
    summary: readCommentDigestRun(latest?.summary ?? null),
  }
}

function article(name: string, authors = [TEREZA]) {
  return seedArticle(app, issueId, name, { at: MADE_AT, authors })
}

function comment(docId: string, at = WRITTEN_AT): string {
  return app.drive.docComments.comment(docId, 'Tady bych přidal zdroj.', at)
}

function digestRow(articleId: string) {
  return app.database.find(commentDigests, { article_id: articleId })
}

function recipients(mail: readonly MailMessage[]): string[] {
  return mail.map((message) => message.to).sort()
}

const NOTHING_SENT: CommentDigestRun = { hasFailed: false, sent: 0, unconfirmed: [] }

describe('the comment digest', () => {
  beforeEach(async () => {
    app = await createTestApp()
    runs = createJobRunStore(app.database)
    issueId = await seedIssue(app)
    failing = new Map()
    unreadable = new Set()
    sendingTakes = new Temporal.Duration()
    readingTakes = new Temporal.Duration()
    access = {
      accessToken: 'test-access-token',
      expiresAt: Temporal.Instant.from('2026-12-15T00:00:00Z'),
      ok: true,
    }
    tokens = 0
  })

  afterEach(async () => {
    await app.close()
  })

  it('asks nothing of Google while no issue is open', async () => {
    let { error, summary } = await run(NINE)
    assert.equal(error, null)
    assert.deepEqual(summary, NOTHING_SENT)
    assert.equal(tokens, 0)
  })

  it('sends nothing while nothing is new, and remembers how far it read', async () => {
    let { articleId } = await article('Noční autobusy')
    let { error, mail, summary } = await run(NINE)
    assert.equal(error, null)
    assert.deepEqual(summary, NOTHING_SENT)
    assert.equal(mail.length, 0)
    let row = await digestRow(articleId)
    assert.equal(row?.reported_until, stamp(Temporal.Instant.from(NINE)))
    assert.equal(row?.suggestion_hashes, '[]')
  })

  it('tells of a comment, a reply and a suggestion once', async () => {
    let commented = await article('Noční autobusy')
    let replied = await article('Proč nechodíme volit', [JAN])
    let suggested = await article('Sbor, který zkouší v kotelně', [LUCIE])
    let old = comment(replied.docId, MADE_AT.subtract({ hours: 1 }))
    comment(commented.docId)
    app.drive.docComments.reply(old, 'Doplněno.', WRITTEN_AT)
    app.drive.docComments.suggest(suggested.docId, 'suggest.abc123')

    let first = await run(NINE)
    assert.deepEqual(recipients(first.mail), [JAN.email, LUCIE.email, TEREZA.email])
    assert.deepEqual(first.summary, { hasFailed: false, sent: 3, unconfirmed: [] })
    assert.equal(
      (await digestRow(suggested.articleId))?.suggestion_hashes,
      JSON.stringify([hashSuggestionId('suggest.abc123')]),
    )

    assert.deepEqual((await run(NOON)).mail, [])
    app.drive.docComments.close(suggested.docId, 'suggest.abc123')
    app.drive.docComments.suggest(suggested.docId, 'suggest.def456')
    let third = await run('2026-12-14T14:00:10Z')
    assert.deepEqual(recipients(third.mail), [LUCIE.email])
    assert.equal(
      (await digestRow(suggested.articleId))?.suggestion_hashes,
      JSON.stringify([hashSuggestionId('suggest.def456')]),
    )
  })

  it('puts all the articles of one author into one e-mail', async () => {
    let first = await article('Noční autobusy')
    let second = await article('Proč nechodíme volit', [
      { ...TEREZA, email: 'Tereza.Vlkova@external.test' },
      JAN,
    ])
    comment(first.docId)
    comment(second.docId)
    let { mail } = await run(NINE)
    assert.deepEqual(recipients(mail), [JAN.email, TEREZA.email])
    let toTereza = mail.find((message) => message.to === TEREZA.email)
    assert.equal(toTereza?.subject, 'Nové připomínky k vašim článkům – 14. 12. 2026')
  })

  it('reads only the articles of open and complete issues that are not removed', async () => {
    let open = await article('Noční autobusy')
    let removed = await article('Odebraný článek', [JAN])
    await app.database.update(articles, removed.articleId, { removed_at: stamp(WRITTEN_AT) })
    let docs = [open.docId, removed.docId]
    for (let [name, change] of [
      ['VDM_2003_1', { closed_at: stamp(WRITTEN_AT) }],
      ['VDM_2003_2', { removed_at: stamp(WRITTEN_AT) }],
    ] as const) {
      let other = await seedIssue(app, name)
      let { docId } = await seedArticle(app, other, name, { at: MADE_AT, authors: [LUCIE] })
      await app.database.update(issues, other, change)
      docs.push(docId)
    }
    for (let docId of docs) comment(docId)
    assert.deepEqual(recipients((await run(NINE)).mail), [TEREZA.email])
  })

  it('tells of what was written while it read with the next run, not never', async () => {
    let { docId } = await article('Noční autobusy')
    readingTakes = Temporal.Duration.from({ seconds: 20 })
    await run(NINE)
    comment(docId, Temporal.Instant.from(NINE).add({ seconds: 5 }))
    assert.deepEqual(recipients((await run(NOON)).mail), [TEREZA.email])
  })

  it('sends an unconfirmed e-mail again under its key, and nobody else theirs anew', async () => {
    let shared = await article('Noční autobusy', [LUCIE, JAN])
    let joined = await article('Proč nechodíme volit', [JAN])
    let apart = await article('Sbor, který zkouší v kotelně')
    for (let { docId } of [shared, joined, apart]) comment(docId)
    failing.set(LUCIE.email, 'timeout')

    let first = await run(NINE)
    assert.equal(first.error, '1 e-mails were not confirmed')
    assert.deepEqual(first.summary, {
      hasFailed: false,
      sent: 2,
      unconfirmed: [{ articleName: 'Noční autobusy', email: LUCIE.email }],
    })
    assert.equal(await digestRow(shared.articleId), null)
    assert.equal(await digestRow(joined.articleId), null)
    assert.notEqual(await digestRow(apart.articleId), null)

    failing.clear()
    let second = await run(NOON)
    assert.equal(second.error, null)
    /* Jan's goes to the mail service too, which knows its key and mails nobody. */
    assert.deepEqual(recipients(second.mail), [JAN.email, LUCIE.email])
    for (let { idempotencyKey, to } of second.mail) {
      let before = first.mail.find((message) => message.to === to)
      assert.equal(idempotencyKey, before?.idempotencyKey)
    }
    assert.deepEqual((await run('2026-12-14T14:00:10Z')).mail, [])
  })

  it('names a refused address in every run, and holds up nobody else’s articles', async () => {
    let refused = await article('Noční autobusy', [LUCIE, JAN])
    let joined = await article('Proč nechodíme volit', [JAN, TEREZA])
    comment(refused.docId)
    comment(joined.docId)
    failing.set(LUCIE.email, 'invalid_recipient')
    let { error, summary } = await run(NINE)
    assert.equal(error, '1 e-mails were not confirmed')
    assert.deepEqual(summary?.unconfirmed, [{ articleName: 'Noční autobusy', email: LUCIE.email }])
    assert.equal(await digestRow(refused.articleId), null)
    assert.notEqual(await digestRow(joined.articleId), null)
    assert.deepEqual(recipients((await run(NOON)).mail), [JAN.email, LUCIE.email])
  })

  it('fails at a Doc it cannot read, holds up no other and tells of it later', async (testContext) => {
    let logged = testContext.mock.method(console, 'error', () => {})
    let gone = await article('Noční autobusy')
    let readable = await article('Proč nechodíme volit', [JAN])
    comment(gone.docId)
    comment(readable.docId)
    unreadable.add(gone.docId)
    let first = await run(NINE)
    assert.equal(first.error, '1 Docs could not be read')
    assert.deepEqual(first.summary, { hasFailed: true, sent: 1, unconfirmed: [] })
    assert.deepEqual(recipients(first.mail), [JAN.email])
    assert.equal(await digestRow(gone.articleId), null)
    assert.match(JSON.stringify(logged.mock.calls), new RegExp(gone.articleId))

    unreadable.delete(gone.docId)
    assert.deepEqual(recipients((await run(NOON)).mail), [TEREZA.email])
  })

  it('fails without a way to Drive and touches no article', async () => {
    let { articleId } = await article('Noční autobusy')
    access = { ok: false, reason: 'disconnected' }
    let { error, summary } = await run(NINE)
    assert.equal(error, 'No access to Drive: disconnected')
    assert.equal(summary?.hasFailed, true)
    assert.equal(await digestRow(articleId), null)
  })

  it('leaves the Docs its time did not reach to the next run, first in the row', async (testContext) => {
    testContext.mock.method(console, 'warn', () => {})
    let made = []
    for (let index = 0; index < 5; index += 1) made.push(await article(`Článek ${index}`))
    readingTakes = Temporal.Duration.from({ minutes: 2 })
    let { error } = await run(NINE)
    assert.equal(error, null)
    let told = await Promise.all(made.map(({ articleId }) => digestRow(articleId)))
    assert.deepEqual(
      told.map((row) => row !== null),
      [true, true, true, false, false],
    )
    let next = await createArticleCommentsStore(app.database).listOpen()
    assert.deepEqual(
      next.slice(0, 2).map(({ name }) => name),
      ['Článek 3', 'Článek 4'],
    )
  })

  it('stops sending when its time is up, and calls nothing unconfirmed it did not send', async (testContext) => {
    testContext.mock.method(console, 'warn', () => {})
    for (let index = 0; index < 6; index += 1) {
      let { docId } = await article(`Článek ${index}`, [
        { email: `autor-${index}@external.test`, name: `Autor ${index}` },
      ])
      comment(docId)
    }
    sendingTakes = Temporal.Duration.from({ minutes: 2 })
    let first = await run(NINE)
    assert.deepEqual(first.summary, { hasFailed: false, sent: 4, unconfirmed: [] })
    sendingTakes = new Temporal.Duration()
    let second = await run(NOON)
    assert.deepEqual(recipients(second.mail), ['autor-4@external.test', 'autor-5@external.test'])
  })

  it('takes up a run its process died in, with the keys that run sent under', async () => {
    let { articleId, docId } = await article('Noční autobusy')
    comment(docId)
    let sent = await run(NINE)
    /* The process died after sending: the run stayed open and nothing was written. */
    await app.database.query(commentDigests).delete()
    await app.database
      .query(jobRuns)
      .update({ error_text: null, finished_at: null, outcome: null, summary: null })

    let runner = runnerAt('2026-12-14T08:14:00Z')
    await runner.runDue()
    assert.equal(app.mail.length, 1)
    clock = Temporal.Instant.from('2026-12-14T08:15:30Z')
    await runner.runDue()
    await runner.stop()
    assert.equal(app.mail.length, 2)
    assert.equal(app.mail[1]?.idempotencyKey, sent.mail[0]?.idempotencyKey)
    assert.equal((await digestRow(articleId))?.reported_until, '2026-12-14T08:15:30.000Z')
  })

  it('keeps no word of a comment', async () => {
    let { docId } = await article('Noční autobusy')
    comment(docId)
    let { mail } = await run(NINE)
    assert.doesNotMatch(JSON.stringify(mail), /přidal zdroj/)
    let kept = [
      await app.database.findMany(jobRuns, {}),
      await app.database.findMany(commentDigests, {}),
    ]
    assert.doesNotMatch(JSON.stringify(kept), /přidal zdroj/)
  })
})
