/**
 * _Úlohy na pozadí_ (`14d`, `14e`): the jobs that report to the app, each in its own
 * words. What every app's jobs page shares is the kit's (`jobs/`). The wording outside the drawing went through the copywriter (`zwo233qd`).
 */

import {
  ARTICLE_COMMENTS_BANNER,
  ARTICLE_COMMENTS_FAILED_CALLOUT,
  ARTICLE_COMMENTS_FAILED_EVENT,
  ARTICLE_COMMENTS_JOB,
  ARTICLE_COMMENTS_JOB_NAME,
  ARTICLE_COMMENTS_SUMMARY,
  ARTICLE_COMMENTS_WINDOWS,
  commentDigestFailureNote,
  commentDigestRunEvent,
  readCommentDigestRun,
  recipientGroups,
  UNCONFIRMED_COMMENTS_TEXT,
  unconfirmedCalloutTitle,
} from './article-comments.ts'
import type { Job } from '@vednemesicnik/server-kit/jobs/job.ts'
import {
  DIGEST_BANNER,
  DIGEST_WINDOW,
  digestFailureNote,
  digestRunEvent,
  isDigestAlarm,
  PROOFREADING_DIGEST_JOB,
  PROOFREADING_DIGEST_JOB_NAME,
  PROOFREADING_DIGEST_SUMMARY,
  readDigestRun,
  STOPPED_DIGEST_TEXT,
  UNCONFIRMED_CALLOUT_TEXT,
  UNCONFIRMED_CALLOUT_TITLE,
  UNCONFIRMED_WAIT_CALLOUT_TEXT,
} from './proofreading-digest.ts'
import { APPROVAL_SEND_JOB, APPROVAL_SEND_JOB_NAME } from './approvals.ts'
import {
  PRINT_HANDOFF_BANNER,
  PRINT_HANDOFF_FAILED_CALLOUT,
  PRINT_HANDOFF_FAILED_EVENT,
  PRINT_HANDOFF_JOB,
  PRINT_HANDOFF_JOB_NAME,
  PRINT_HANDOFF_SUMMARY,
} from './print-handoff.ts'
import { REPLY_CHECK_JOB, REPLY_CHECK_JOB_NAME } from './reply-check.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/**
 * The jobs that report their runs through the app's API, in the order `14d` lists them. A job that
 * still reads the sheets is not here: it never reports, and _Zatím se neohlásila_ would be said of
 * a job that runs.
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
  {
    failedCallout: tied`Úloha skončila s chybou. Na dílech se nic nezměnilo.`,
    failedEvent: tied`Skončila s chybou, na dílech se nic nezměnilo`,
    /* True of a run that never reported too: an artwork changes only when its run reports. */
    failingBanner: tied`Odpovědi k obrazovým dílům se teď v aplikaci nepromítají do stavu děl.`,
    key: REPLY_CHECK_JOB,
    name: REPLY_CHECK_JOB_NAME,
    summary: tied`přečte „Souhlasím“ k licencím, archivuje`,
  },
  {
    /* A failed run may have copied some texts and artworks and not others (`84m2ye59`). */
    failedCallout: PRINT_HANDOFF_FAILED_CALLOUT,
    failedEvent: PRINT_HANDOFF_FAILED_EVENT,
    failingBanner: PRINT_HANDOFF_BANNER,
    key: PRINT_HANDOFF_JOB,
    name: PRINT_HANDOFF_JOB_NAME,
    summary: PRINT_HANDOFF_SUMMARY,
  },
  {
    failedCallout: ARTICLE_COMMENTS_FAILED_CALLOUT,
    /* A run the job reported failed keeps the generic Callout; the e-mails it could not confirm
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
    schedule: ARTICLE_COMMENTS_WINDOWS,
    summary: ARTICLE_COMMENTS_SUMMARY,
  },
  {
    failedCallout: UNCONFIRMED_CALLOUT_TEXT,
    failedCalloutOf(run, _generic, canStart) {
      let digest = readDigestRun(run.summary)
      if (digest?.kind === 'no-address') return null
      return {
        text: canStart ? UNCONFIRMED_CALLOUT_TEXT : UNCONFIRMED_WAIT_CALLOUT_TEXT,
        title: UNCONFIRMED_CALLOUT_TITLE,
      }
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
    schedule: DIGEST_WINDOW,
    stoppedText: STOPPED_DIGEST_TEXT,
    summary: PROOFREADING_DIGEST_SUMMARY,
  },
]

export function jobByKey(key: string | undefined): Job | null {
  return JOBS.find((job) => job.key === key) ?? null
}
