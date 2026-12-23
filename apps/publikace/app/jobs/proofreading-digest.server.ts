import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import type { ArticleStore } from '../data/articles.server.ts'
import type { JobRunStore } from '../data/job-runs.server.ts'
import type { ProofreadersStore } from '../data/proofreaders.server.ts'
import {
  type DigestRun,
  digestOf,
  PROOFREADING_DIGEST_JOB,
  readDigestRun,
  writeDigestRun,
} from '../domain/proofreading-digest.ts'
import { digestEmail } from '../mail/proofreading-digest-email.server.ts'

export type ProofreadingDigestDependencies = {
  articles: ArticleStore
  mailer: Mailer
  now: () => Temporal.Instant
  /** `APP_ORIGIN`, which the digest's links lead to. */
  origin: string
  proofreaders: ProofreadersStore
  reportError: ReportError
  runs: JobRunStore
}

/* The runs are kept for 30 days: one a day, and a few by hand. */
const RUNS_FOR_LAST_SENT = 100

/** `lastSent` is `undefined` when the run broke before it was read, so before anything was sent. */
function unconfirmed(lastSent: Temporal.Instant | null | undefined): DigestRun {
  if (lastSent === undefined) return { kind: 'unconfirmed' }
  return { after: lastSent?.toString() ?? null, kind: 'unconfirmed' }
}

/**
 * One run of the proofreaders' digest: builds it, sends it when there is something new and an
 * address to send it to, and records what a confirmed digest told. A digest the Mailer did not
 * confirm marks nothing, so the next run sends it again, under the same idempotency key while its
 * content is the same. That is also why a run its process died in can be repeated.
 */
export function createProofreadingDigest({
  articles,
  mailer,
  now,
  origin,
  proofreaders,
  reportError,
  runs,
}: ProofreadingDigestDependencies): () => Promise<JobReport> {
  /**
   * When the last digest the Mailer confirmed was started: it changes with every confirmed send
   * and stays across the retries of one that was not, which is what the idempotency key needs. An
   * unconfirmed run carries it on, since the run it was read from may be deleted before the retry.
   */
  async function lastSentAt(): Promise<Temporal.Instant | null> {
    for (let { startedAt, summary } of await runs.latestRuns(
      PROOFREADING_DIGEST_JOB,
      RUNS_FOR_LAST_SENT,
    )) {
      let run = readDigestRun(summary)
      if (run?.kind === 'sent') return startedAt
      if (run?.kind === 'unconfirmed' && run.after !== undefined) {
        return run.after === null ? null : Temporal.Instant.from(run.after)
      }
    }
    return null
  }

  /** Builds and sends the digest, and says how it went; nothing is recorded as told before. */
  async function send(
    lastSent: Temporal.Instant | null,
  ): Promise<{ error: string | null; run: DigestRun }> {
    let digest = digestOf(await articles.listForDigest())
    if (digest === null) return { error: null, run: { kind: 'nothing' } }
    let address = await proofreaders.find()
    if (address === null) {
      return { error: 'No address of the proofreaders', run: { kind: 'no-address' } }
    }

    let result = await mailer(
      digestEmail({
        digest,
        lastSentAt: lastSent,
        origin,
        to: address.email,
        today: now(),
      }),
    )
    if (!result.ok) return { error: result.error, run: unconfirmed(lastSent) }

    await articles.markAnnounced(
      {
        cancelled: digest.cancelled.map(({ handedOverAt, id }) => ({ handedOverAt, id })),
        handedOver: digest.handedOver.map(({ handedOverAt, id }) => ({ handedOverAt, id })),
      },
      now(),
    )
    return {
      error: null,
      run: {
        cancelled: digest.cancelled.length,
        handedOver: digest.handedOver.length,
        kind: 'sent',
        waiting: digest.waiting.length,
      },
    }
  }

  return async () => {
    let lastSent: Temporal.Instant | null | undefined
    try {
      lastSent = await lastSentAt()
      let { error, run } = await send(lastSent)
      return { error, summary: writeDigestRun(run) }
    } catch (error) {
      /* The database did not answer midway: whatever went is unknown, as a send the Mailer did not
         confirm, and the page says so instead of a bare failure. */
      console.error('[jobs] the proofreading digest failed:', error)
      reportError(error, 'jobs')
      let message = error instanceof Error ? error.message : 'unknown error'
      return { error: message, summary: writeDigestRun(unconfirmed(lastSent)) }
    }
  }
}
