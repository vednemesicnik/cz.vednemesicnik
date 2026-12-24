import { createHash } from 'node:crypto'

import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { type ClauseToSend, createArticleApprovalsStore } from './data/article-approvals.server.ts'
import { createArticleStore } from './data/articles.server.ts'
import { createJobRunStore } from './data/job-runs.server.ts'
import { APPROVAL_SEND_JOB, type ClauseOutcome } from './domain/approvals.ts'
import type { ReportDecision, ReportedArchive } from './domain/reply-check.ts'
import type { DriveAccessToken } from './drive/access-token.server.ts'
import { createArtworkFiles } from './drive/artwork-files.server.ts'
import { createFinalVersionPdfReader } from './drive/final-version-pdf.server.ts'
import { fetchUntil } from './drive/http.server.ts'
import { createArticleApprovals } from './jobs/article-approvals.server.ts'
import type { TestApp } from './test-app.server.ts'

/** Final versions that wait for the job, what a run of it leaves behind, and runs of it. */

const PROOFREADER = { email: 'lenka.svobodova@vednemesicnik.test', name: 'Lenka Svobodová' }
const RECEIVED = Temporal.Instant.from('2026-11-14T07:12:00Z')

/** An article taken and marked, its PDF on the fake Drive: each author's clause waits to be sent. */
export async function seedFinalVersion(
  app: TestApp,
  article: { articleId: string; folderId: string },
  {
    at = Temporal.Now.instant(),
    pdf = `%PDF ${article.articleId}`,
  }: { at?: Temporal.Instant; pdf?: string } = {},
): Promise<{ hash: string; pdfFileId: string }> {
  let { articleId, folderId } = article
  let articles = createArticleStore(app.database)
  /* To the millisecond, as the database keeps a take: the marking must find the same one. */
  let takenAt = Temporal.Instant.fromEpochMilliseconds(at.epochMilliseconds)
  await articles.takeProofreading(articleId, PROOFREADER, takenAt, 'writing')
  let bytes = new TextEncoder().encode(pdf)
  let hash = createHash('sha256').update(bytes).digest('hex')
  let pdfFileId = `pdf-${articleId}`
  app.drive.seedPdf(pdfFileId, `${hash}.pdf`, folderId, bytes)
  let outcome = await articles.markFinalVersion({
    at: takenAt,
    by: PROOFREADER,
    id: articleId,
    pdf: {
      attemptKey: `a-${articleId}`,
      docContentHash: null,
      docModifiedAt: null,
      fileId: pdfFileId,
      hash,
    },
    takenAt,
  })
  if (outcome.kind !== 'done') {
    throw new Error(`The final version was not marked (${outcome.kind}).`)
  }
  return { hash, pdfFileId }
}

/** What the sending half of a run leaves behind: every waiting clause taken and ended this way. */
export async function sendWaiting(
  app: TestApp,
  outcome: ClauseOutcome = { kind: 'sent' },
  at = Temporal.Now.instant(),
): Promise<ClauseToSend[]> {
  let approvals = createArticleApprovalsStore(app.database)
  let clauses = await approvals.takeToSend(at)
  await approvals.recordSendings(
    clauses.map(({ clauseKey, sendKey }) => ({ clauseKey, outcome, sendKey })),
    at,
  )
  return clauses
}

/** What the reading half of a run leaves behind: the reply, and its archive if any. */
export function replyToClause(
  app: TestApp,
  clauseKey: string,
  text: string,
  options: {
    archive?: ReportedArchive
    at?: Temporal.Instant
    isExact?: boolean
    messageId?: string
    receivedAt?: Temporal.Instant
  } = {},
): Promise<ReportDecision['answer'] | null> {
  return createArticleApprovalsStore(app.database).record(
    clauseKey,
    {
      archive: options.archive ?? null,
      reply: {
        messageId: options.messageId ?? `m-${newKey()}`,
        receivedAt: options.receivedAt ?? RECEIVED,
        text,
        threadId: 't',
      },
      state: options.isExact === true ? 'reply_matches' : 'other_reply',
    },
    options.at ?? Temporal.Now.instant(),
  )
}

/**
 * The final version of an article with one author, sent, whose author answered something other
 * than „Souhlasím“. Gives back the clause's ID, as its card in _Ke kontrole_ names it.
 */
export async function seedReplyToReview(
  app: TestApp,
  article: { articleId: string; folderId: string },
  text: string,
): Promise<string> {
  await seedFinalVersion(app, article)
  let at = Temporal.Now.instant()
  let runs = createJobRunStore(app.database)
  await runs.start({ at, intervalMinutes: 30, job: APPROVAL_SEND_JOB, runKey: newKey() })
  let [clause] = await sendWaiting(app)
  await replyToClause(app, clause?.clauseKey ?? '', text, { messageId: 'm-article' })
  let queue = await createArticleStore(app.database).reviewQueue()
  return queue[0]?.id ?? ''
}

type ApprovalsJobOptions = {
  mailer?: Mailer
  now?: () => Temporal.Instant
  token?: () => Promise<DriveAccessToken>
}

/** The job on the fake Drive, Mailer and mailbox, which remembers from run to run what it does. */
export function approvalsJob(
  app: TestApp,
  {
    mailer = async (message) => {
      app.mail.push(message)
      return { ok: true }
    },
    now = Temporal.Now.instant,
    token = async () => ({
      accessToken: 'test-access-token',
      expiresAt: now().add({ hours: 1 }),
      ok: true,
    }),
  }: ApprovalsJobOptions = {},
): (at: Temporal.Instant) => Promise<JobReport> {
  return createArticleApprovals({
    approvals: createArticleApprovalsStore(app.database),
    archiveFiles: (accessToken, signal) =>
      createArtworkFiles({ accessToken, fetch: fetchUntil(app.drive.fetch, signal) }),
    mailer,
    now,
    readPdf: (accessToken, signal) =>
      createFinalVersionPdfReader({ accessToken, fetch: fetchUntil(app.drive.fetch, signal) }),
    replyCheck: app.mailbox,
    token,
  })
}

/** One run of a job that has not run before, with its clock where `now` puts it. */
export function runApprovals(
  app: TestApp,
  {
    at = Temporal.Now.instant(),
    now = () => at,
    ...options
  }: ApprovalsJobOptions & { at?: Temporal.Instant } = {},
): Promise<JobReport> {
  return approvalsJob(app, { now, ...options })(at)
}
