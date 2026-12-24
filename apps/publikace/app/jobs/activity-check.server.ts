import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { Mailer, MailResult } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import type { ActivityCheckStore } from '../data/activity-check.server.ts'
import { type ActivityRun, COUNTED_AS, writeActivityRun } from '../domain/activity-check.ts'
import type { ActivityEmail } from '../domain/activity-email-text.ts'
import { type ActivityEmailSetup, activityEmail } from '../mail/activity-email.server.ts'

export type ActivityCheckDependencies = Omit<ActivityEmailSetup, 'linkSecret'> & {
  checks: ActivityCheckStore
  /** `ACTIVITY_LINK_SECRET`; without it the job fails before it writes anything. */
  linkSecret: string | null
  mailer: Mailer
}

/** How many e-mails are on their way at once. */
const BATCH_SIZE = 8

/**
 * The most e-mails one run sends; the rest go the next day. With the mail service silent, so that
 * each batch waits for its time limit, the run still ends within `RUN_LIMIT_MINUTES`.
 */
const RUN_SIZE = 200

type Sent = { email: ActivityEmail; result: MailResult }

/**
 * The address is written so that the mail service takes it for none. Any other failure counts as
 * unconfirmed, a refusal of the message itself included: that is the app's fault, and it would stop
 * the e-mails to everybody without a sign.
 */
function isRefusedAddress(result: MailResult): boolean {
  return !result.ok && result.error === 'invalid_recipient'
}

/** What a run did, told from what it sent and whom it dropped. */
function runOf(sent: readonly Sent[], drops: number): ActivityRun {
  let confirmed = sent.filter(({ result }) => result.ok)
  let failed = sent.filter(({ result }) => !result.ok)
  let people = (count: 'questions' | 'reminders' | 'warnings') =>
    new Set(
      confirmed.flatMap(({ email }) => (COUNTED_AS[email.step] === count ? [email.roundId] : [])),
    ).size
  let refused = failed.filter(({ result }) => isRefusedAddress(result)).length
  return {
    drops,
    questions: people('questions'),
    refused,
    reminders: people('reminders'),
    unconfirmed: failed.length - refused,
    warnings: people('warnings'),
  }
}

/**
 * One day's run of the activity question. Every e-mail is written down before it is sent and keeps
 * its key, and nothing is asked of the network while the database is held; so a run that died in the
 * middle can be repeated, and one the mail service did not confirm goes again the next day.
 */
export function createActivityCheck({
  checks,
  linkSecret,
  mailer,
  ...setup
}: ActivityCheckDependencies): (at: Temporal.Instant) => Promise<JobReport> {
  return async (at) => {
    if (linkSecret === null) throw new Error('ACTIVITY_LINK_SECRET is not set')
    let emailSetup = { ...setup, linkSecret }
    await checks.begin(at)

    let sent: Sent[] = []
    let drops = 0
    while (sent.length < RUN_SIZE) {
      let { dropped, emails } = await checks.nextBatch(at, {
        size: Math.min(BATCH_SIZE, RUN_SIZE - sent.length),
        tried: new Set(sent.map(({ email }) => email.noticeId)),
      })
      drops += dropped
      if (emails.length === 0) break
      let results = await Promise.all(
        emails.map(async (email) => ({
          email,
          result: await mailer(activityEmail(email, emailSetup)),
        })),
      )
      await checks.record(
        results.flatMap(({ email, result }) => (result.ok ? [email.noticeId] : [])),
        at,
      )
      sent.push(...results)
    }

    let run = runOf(sent, drops)
    let error = run.unconfirmed === 0 ? null : `${run.unconfirmed} e-mails were not confirmed`
    return { error, summary: writeActivityRun(run) }
  }
}
