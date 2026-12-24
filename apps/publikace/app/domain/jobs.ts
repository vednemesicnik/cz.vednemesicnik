/**
 * _Úlohy na pozadí_ (`14d`, `14e`): the background jobs, each in its own words. What every
 * app's jobs page shares is the kit's (`jobs/`). The wording outside the drawing went through the
 * copywriter (`zwo233qd`).
 */

import {
  ACTIVITY_CHECK_BANNER,
  ACTIVITY_CHECK_FAILED_CALLOUT,
  ACTIVITY_CHECK_FAILED_EVENT,
  ACTIVITY_CHECK_FAILURE_NOTE,
  ACTIVITY_CHECK_JOB,
  ACTIVITY_CHECK_JOB_NAME,
  ACTIVITY_CHECK_SUMMARY,
  ACTIVITY_CHECK_TIMES,
  activityFailedCallout,
  activityRunEvent,
  readActivityRun,
} from './activity-check.ts'
import {
  ARTICLE_COMMENTS_BANNER,
  ARTICLE_COMMENTS_FAILED_CALLOUT,
  ARTICLE_COMMENTS_FAILED_EVENT,
  ARTICLE_COMMENTS_JOB,
  ARTICLE_COMMENTS_JOB_NAME,
  ARTICLE_COMMENTS_SUMMARY,
  ARTICLE_COMMENTS_TIMES,
  commentDigestFailureNote,
  commentDigestRunEvent,
  readCommentDigestRun,
  recipientGroups,
  UNCONFIRMED_COMMENTS_TEXT,
  unconfirmedCalloutTitle,
} from './article-comments.ts'
import type { Job } from '@vednemesicnik/server-kit/jobs/job.ts'
import type { ScheduledJob } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import {
  DIGEST_BANNER,
  DIGEST_TIMES,
  digestFailureNote,
  digestRunEvent,
  isDigestAlarm,
  PROOFREADING_DIGEST_JOB,
  PROOFREADING_DIGEST_JOB_NAME,
  PROOFREADING_DIGEST_SUMMARY,
  readDigestRun,
  UNCONFIRMED_CALLOUT_TEXT,
  UNCONFIRMED_CALLOUT_TITLE,
} from './proofreading-digest.ts'
import { APPROVAL_SEND_JOB, APPROVAL_SEND_JOB_NAME } from './approvals.ts'
import {
  PRINT_HANDOFF_BANNER,
  PRINT_HANDOFF_FAILED_CALLOUT,
  PRINT_HANDOFF_FAILED_EVENT,
  PRINT_HANDOFF_JOB,
  PRINT_HANDOFF_JOB_NAME,
  PRINT_HANDOFF_SUMMARY,
  PRINT_HANDOFF_TIMES,
} from './print-handoff.ts'
import {
  REPLY_CHECK_BANNER,
  REPLY_CHECK_FAILED_CALLOUT,
  REPLY_CHECK_FAILED_EVENT,
  REPLY_CHECK_JOB,
  REPLY_CHECK_JOB_NAME,
  REPLY_CHECK_SUMMARY,
  REPLY_CHECK_TIMES,
} from './reply-check.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** The jobs the app runs in its own process, by the key `job_runs` names them with. */
export type AppJobKey =
  | typeof ACTIVITY_CHECK_JOB
  | typeof ARTICLE_COMMENTS_JOB
  | typeof PRINT_HANDOFF_JOB
  | typeof PROOFREADING_DIGEST_JOB
  | typeof REPLY_CHECK_JOB

export const APP_JOBS: readonly ScheduledJob<AppJobKey>[] = [
  {
    failedCallout: REPLY_CHECK_FAILED_CALLOUT,
    failedEvent: REPLY_CHECK_FAILED_EVENT,
    failingBanner: REPLY_CHECK_BANNER,
    key: REPLY_CHECK_JOB,
    name: REPLY_CHECK_JOB_NAME,
    /* Safe to repeat: a run takes the PDF it finds by its key before it makes one. */
    resumesAfter: Temporal.Duration.from({ minutes: 15 }),
    schedule: REPLY_CHECK_TIMES,
    summary: REPLY_CHECK_SUMMARY,
  },
  {
    /* A failed run may have copied some texts and artworks and not others (`84m2ye59`). */
    failedCallout: PRINT_HANDOFF_FAILED_CALLOUT,
    failedEvent: PRINT_HANDOFF_FAILED_EVENT,
    failingBanner: PRINT_HANDOFF_BANNER,
    key: PRINT_HANDOFF_JOB,
    name: PRINT_HANDOFF_JOB_NAME,
    /* Safe to repeat: a run takes the copies it finds by their tags before it makes any. */
    resumesAfter: Temporal.Duration.from({ minutes: 15 }),
    schedule: PRINT_HANDOFF_TIMES,
    summary: PRINT_HANDOFF_SUMMARY,
  },
  {
    failedCallout: ARTICLE_COMMENTS_FAILED_CALLOUT,
    /* A run that failed in itself keeps the generic Callout; the e-mails it could not confirm
       stand under it all the same. */
    failedCalloutOf(run, generic) {
      let digest = readCommentDigestRun(run.summary)
      if (digest === null) return { text: generic, title: null }
      let groups = recipientGroups(digest).map(({ articles, lead }) => ({ items: articles, lead }))
      if (digest.hasFailed) return { groups, text: generic, title: null }
      return { groups, text: UNCONFIRMED_COMMENTS_TEXT, title: unconfirmedCalloutTitle(digest) }
    },
    failedEvent: ARTICLE_COMMENTS_FAILED_EVENT,
    failingBanner: ARTICLE_COMMENTS_BANNER,
    failureNote(run) {
      let digest = readCommentDigestRun(run.summary)
      return digest === null ? null : commentDigestFailureNote(digest)
    },
    key: ARTICLE_COMMENTS_JOB,
    name: ARTICLE_COMMENTS_JOB_NAME,
    runEvent(run) {
      let digest = readCommentDigestRun(run.summary)
      return digest === null ? null : commentDigestRunEvent(digest)
    },
    /* Safe to repeat: the Mailer sends nothing twice under one key (`commentDigestKey`). */
    resumesAfter: Temporal.Duration.from({ minutes: 15 }),
    schedule: ARTICLE_COMMENTS_TIMES,
    summary: ARTICLE_COMMENTS_SUMMARY,
  },
  {
    failedCallout: UNCONFIRMED_CALLOUT_TEXT,
    failedCalloutOf(run) {
      let digest = readDigestRun(run.summary)
      if (digest?.kind === 'no-address') return null
      return { text: UNCONFIRMED_CALLOUT_TEXT, title: UNCONFIRMED_CALLOUT_TITLE }
    },
    failedEvent: UNCONFIRMED_CALLOUT_TITLE,
    failingBanner: DIGEST_BANNER,
    failureNote(run) {
      let digest = readDigestRun(run.summary)
      return digest === null ? null : digestFailureNote(digest)
    },
    isAlarm: isDigestAlarm,
    key: PROOFREADING_DIGEST_JOB,
    name: PROOFREADING_DIGEST_JOB_NAME,
    runEvent(run) {
      let digest = readDigestRun(run.summary)
      return digest === null ? null : digestRunEvent(digest)
    },
    /* Safe to repeat: the Mailer sends nothing twice under one key (`digestIdempotencyKey`). */
    resumesAfter: Temporal.Duration.from({ minutes: 15 }),
    schedule: DIGEST_TIMES,
    summary: PROOFREADING_DIGEST_SUMMARY,
  },
  {
    failedCallout: ACTIVITY_CHECK_FAILED_CALLOUT,
    failedCalloutOf: (run) => activityFailedCallout(readActivityRun(run.summary)),
    failedEvent: ACTIVITY_CHECK_FAILED_EVENT,
    failingBanner: ACTIVITY_CHECK_BANNER,
    failureNote(run) {
      let activity = readActivityRun(run.summary)
      return activity === null || activity.unconfirmed === 0 ? null : ACTIVITY_CHECK_FAILURE_NOTE
    },
    key: ACTIVITY_CHECK_JOB,
    name: ACTIVITY_CHECK_JOB_NAME,
    runEvent(run) {
      let activity = readActivityRun(run.summary)
      return activity === null ? null : activityRunEvent(activity)
    },
    /* Safe to repeat: every e-mail keeps its key, which the Mailer knows for three days. */
    resumesAfter: Temporal.Duration.from({ minutes: 15 }),
    schedule: ACTIVITY_CHECK_TIMES,
    summary: ACTIVITY_CHECK_SUMMARY,
  },
]

export function appJobByKey(key: string): ScheduledJob<AppJobKey> | null {
  return APP_JOBS.find((job) => job.key === key) ?? null
}

/**
 * Every job the app has runs of, in the order `14d` lists them: those in Apps Script, which report
 * theirs through the app's API, and the app's own. A job that still reads the sheets is not here: it
 * never reports, and _Zatím se neohlásila_ would be said of a job that runs.
 */
export const JOBS: readonly Job[] = [
  {
    /* A failed run may still have sent some e-mails and archived some consents: it fails when one
       e-mail went unconfirmed or the replies could not be read at all (`ey9bfcxx`). */
    failedCallout: tied`Úloha skončila s chybou. Některé žádosti už mohly odejít a některé souhlasy se mohly uložit.`,
    failedEvent: 'Skončila s chybou',
    failingBanner: tied`Žádosti a odpovědi u článků se teď nemusí správně promítat do stavu článků.`,
    key: APPROVAL_SEND_JOB,
    name: APPROVAL_SEND_JOB_NAME,
    summary: tied`pošle finální verze autorům, přečte „Souhlasím“, archivuje`,
  },
  ...APP_JOBS,
]

export function jobByKey(key: string | undefined): Job | null {
  return JOBS.find((job) => job.key === key) ?? null
}
