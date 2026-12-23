import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import { logLine } from '@vednemesicnik/server-kit/log-line.ts'

import type { ArticleApprovalsStore, OpenClause } from '../data/article-approvals.server.ts'
import { APPROVAL_SUBJECT_PREFIX, VERIFIED_CONSENT_NOTE } from '../domain/approvals.ts'
import { messageOf } from './attempt.ts'
import {
  type ConsentRequest,
  type RepliesDependencies,
  readReplies,
} from './read-replies.server.ts'
import { sendClauses, type SendingDependencies } from './send-clauses.server.ts'

export type ArticleApprovalsDependencies = RepliesDependencies &
  Omit<SendingDependencies, 'approvals'> & { approvals: ArticleApprovalsStore }

/*
 * How long after its start a run begins another e-mail, tries an unconfirmed one again, and begins
 * to archive another consent. An e-mail takes a minute at most and the question about the replies
 * four, so the sending always leaves the reading its time.
 */
const SENDING_LIMIT = Temporal.Duration.from({ minutes: 3 })
const RETRY_LIMIT = Temporal.Duration.from({ minutes: 3, seconds: 30 })
const ARCHIVING_LIMIT = Temporal.Duration.from({ minutes: 7 })

/**
 * When every call to Google still going on is cut off, so that a run ends within
 * `RUN_LIMIT_MINUTES` however slowly it answers.
 */
const CALLS_LIMIT_MS = 9 * 60_000

/* The PDF's words, the same in every consent archived before. */
const PDF_HEADING = 'Redakční doložka – konverzace'

/**
 * One run of the article approvals: sends the final versions that wait to their authors, then reads
 * the replies to those sent and files each consent in `Licence`. Trouble with the first half never
 * keeps the second from its turn; either one's fails the run.
 */
export function createArticleApprovals({
  approvals,
  mailer,
  readPdf,
  ...dependencies
}: ArticleApprovalsDependencies): (at: Temporal.Instant) => Promise<JobReport> {
  let { now, token } = dependencies
  return async (at) => {
    let start = now()
    let isBefore = (limit: Temporal.Duration) => () =>
      Temporal.Instant.compare(now(), start.add(limit)) < 0
    let signal = AbortSignal.timeout(CALLS_LIMIT_MS)
    let sendingError: string | null
    try {
      sendingError = await sendClauses(
        { approvals, mailer, now, readPdf, token },
        { at, canBegin: isBefore(SENDING_LIMIT), canRetry: isBefore(RETRY_LIMIT), signal },
      )
    } catch (error) {
      sendingError = `Sending failed: ${messageOf(error)}`
      console.error(`[jobs] article approvals: ${logLine(sendingError)}`)
    }

    let requests = (await approvals.listOpen(at)).map(consentRequest)
    let readingError = await readReplies(dependencies, approvals, requests, {
      hasTime: isBefore(ARCHIVING_LIMIT),
      log: { job: 'article approvals', request: 'clause' },
      signal,
    })
    /* The same trouble with Drive in both halves is said once. */
    let errors = new Set([sendingError, readingError].filter((error) => error !== null))
    return { error: errors.size > 0 ? [...errors].join('; ') : null, summary: null }
  }
}

function consentRequest(clause: OpenClause): ConsentRequest {
  return {
    consentId: clause.id,
    fileName: `${clause.authorName} - redakční doložka`,
    id: clause.clauseKey,
    licencesFolderId: clause.licencesFolderId,
    page: {
      facts: [
        { label: 'Autor', value: clause.authorName },
        { label: 'E-mail', value: clause.authorEmail },
        { label: 'Článek', value: clause.articleName },
      ],
      heading: PDF_HEADING,
      verifiedNote: VERIFIED_CONSENT_NOTE,
    },
    sender: clause.authorEmail,
    subjectContains: [clause.articleName],
    subjectPrefix: APPROVAL_SUBJECT_PREFIX,
    subjectTag: clause.clauseKey,
  }
}
