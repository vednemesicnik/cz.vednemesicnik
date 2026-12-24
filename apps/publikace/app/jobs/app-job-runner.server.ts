import {
  createJobRunner,
  type JobRunner,
} from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { createRunMeter } from '@vednemesicnik/server-kit/jobs/run-meter.server.ts'
import { ignoreErrors } from '@vednemesicnik/server-kit/report.ts'
import type { Database } from 'remix/data-table'

import {
  activityLinkSecret,
  authorizedDomain,
  type Environment,
  isProduction,
} from '../auth/environment.server.ts'
import { createActivityCheckStore } from '../data/activity-check.server.ts'
import { createArticleApprovalsStore } from '../data/article-approvals.server.ts'
import { createArtworkRepliesStore } from '../data/artwork-replies.server.ts'
import { createArticleCommentsStore } from '../data/article-comments.server.ts'
import { createJobRunStore } from '../data/job-runs.server.ts'
import { createPrintHandoffStore } from '../data/print-handoff.server.ts'
import { createProofreadersStore } from '../data/proofreaders.server.ts'
import { APP_JOBS, type AppJobKey } from '../domain/jobs.ts'
import type { ArticleSetup } from '../drive/article-setup.server.ts'
import { createActivityCheck } from './activity-check.server.ts'
import { createArticleApprovals } from './article-approvals.server.ts'
import { createArtworkReplies } from './artwork-replies.server.ts'
import { createCommentDigest } from './comment-digest.server.ts'
import { createPrintHandoff } from './print-handoff.server.ts'
import { createProofreadingDigest } from './proofreading-digest.server.ts'

/**
 * The runner of the jobs the app keeps the time of itself (`APP_JOBS`), on the articles, the
 * Drive account and the Mailer of the app's setup. `createPublikace` looks at the clock with it and stops it.
 *
 * Only production measures the runs: elsewhere a fake answers instead of Google at once, so the
 * figures would say nothing, and every run would wait for the meter's quiet window.
 */
export function createAppJobRunner(
  {
    archiveFiles,
    articles,
    attachmentMailer,
    docComments,
    mailer,
    now,
    origin,
    printDrive,
    readFinalVersionPdf,
    replyCheck,
    reportError = ignoreErrors,
    token,
  }: ArticleSetup,
  {
    database,
    domain,
    environment,
  }: {
    database: Database
    /** Defaults to `AUTHORIZED_DOMAIN`. */
    domain?: string
    environment: Environment
  },
): JobRunner<AppJobKey> {
  let runs = createJobRunStore(database)
  let proofreaders = createProofreadersStore(database)
  return createJobRunner({
    jobs: APP_JOBS,
    meter: isProduction(environment) ? createRunMeter({ database, reportError, runs }) : undefined,
    now,
    reportError,
    runs,
    work: {
      'activity-check': createActivityCheck({
        checks: createActivityCheckStore(database),
        domain: domain ?? authorizedDomain(environment),
        linkSecret: activityLinkSecret(environment),
        mailer,
        origin,
      }),
      'approval-send': createArticleApprovals({
        approvals: createArticleApprovalsStore(database),
        archiveFiles,
        mailer: attachmentMailer,
        now,
        readPdf: readFinalVersionPdf,
        replyCheck,
        token,
      }),
      'article-comments': createCommentDigest({
        comments: createArticleCommentsStore(database),
        docComments,
        mailer,
        now,
        token,
      }),
      'artwork-replies': createArtworkReplies({
        archiveFiles,
        now,
        replies: createArtworkRepliesStore(database),
        replyCheck,
        token,
      }),
      'print-handoff': createPrintHandoff({
        handoffs: createPrintHandoffStore(database),
        now,
        printDrive,
        token,
      }),
      'proofreading-digest': createProofreadingDigest({
        articles,
        mailer,
        now,
        origin,
        proofreaders,
        reportError,
        runs,
      }),
    },
  })
}
