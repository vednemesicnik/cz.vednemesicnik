import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'

import { createArtworkRepliesStore } from './data/artwork-replies.server.ts'
import type { BatchRow } from './data/artworks.server.ts'
import { createJobRunStore } from './data/job-runs.server.ts'
import { REPLY_CHECK_JOB, type ReportDecision, type ReportedArchive } from './domain/reply-check.ts'
import type { DriveAccessToken } from './drive/access-token.server.ts'
import { createArtworkFiles } from './drive/artwork-files.server.ts'
import { fetchUntil } from './drive/http.server.ts'
import { createArtworkReplies } from './jobs/artwork-replies.server.ts'
import type { ReplyCheckItem } from './mail/reply-check.server.ts'
import type { TestApp } from './test-app.server.ts'

/** What tests put into the mailbox of the artworks' consents, and runs of the job that reads it. */

/** Written above the quoted request and under it, as a mail client sends it and the checker hands it over. */
export const REPLY_UNDER_QUOTE = [
  'Souhlasím',
  '',
  'st 11. 11. 2026 v 9:12 odesílatel Publikace Vedneměsíčník <',
  'publikace@vednemesicnik.test> napsal:',
  '',
  '> Dobrý den,',
  '>',
  '> v souvislosti s připravovanou publikací vás prosíme o potvrzení níže',
  '> uvedeného souhlasu.',
  '>',
  ...Array.from({ length: 12 }, (_, index) => `> ${index + 1}. odstavec podmínek souhlasu.`),
  '>',
  '> Prosím, potvrďte souhlas odpovědí na tento e-mail jediným slovem',
  '> „Souhlasím“.',
  '',
  'Ale bez třetího obrázku.',
].join('\n')

/** When each reply of `replyTo` was received. */
export const RECEIVED = Temporal.Instant.from('2026-11-14T06:12:00Z')

/**
 * What a run of the reply check leaves behind: the reply, and its archive if any. `messageId` is
 * that of a reply an earlier run read already; without it the reply is a new one.
 */
export async function replyTo(
  app: TestApp,
  batch: Pick<BatchRow, 'id'>,
  text: string,
  options: { archive?: ReportedArchive; isExact?: boolean; messageId?: string } = {},
): Promise<ReportDecision['answer'] | null> {
  let runs = createJobRunStore(app.database)
  let runKey = newKey()
  let at = Temporal.Now.instant()
  await runs.start({ at, intervalMinutes: 30, job: REPLY_CHECK_JOB, runKey })
  return createArtworkRepliesStore(app.database).record(
    batch.id,
    {
      archive: options.archive ?? null,
      reply: {
        messageId: options.messageId ?? `m-${newKey()}`,
        receivedAt: RECEIVED,
        text,
        threadId: 't-1',
      },
      state: options.isExact === true ? 'reply_matches' : 'other_reply',
    },
    at,
  )
}

/** One run of the job on the fake mailbox and Drive, with its clock where `now` puts it. */
export function runReplies(
  app: TestApp,
  {
    at = Temporal.Now.instant(),
    now = () => at,
    token = async () => ({
      accessToken: 'test-access-token',
      expiresAt: at.add({ hours: 1 }),
      ok: true,
    }),
  }: {
    at?: Temporal.Instant
    now?: () => Temporal.Instant
    token?: () => Promise<DriveAccessToken>
  } = {},
): Promise<JobReport> {
  let run = createArtworkReplies({
    archiveFiles: (accessToken, signal) =>
      createArtworkFiles({ accessToken, fetch: fetchUntil(app.drive.fetch, signal) }),
    now,
    replies: createArtworkRepliesStore(app.database),
    replyCheck: app.mailbox,
    token,
  })
  return run()
}

/** What the mailbox was asked in one run of the job. */
export async function askedInRun(app: TestApp): Promise<ReplyCheckItem[]> {
  let before = app.mailbox.asked.length
  await runReplies(app)
  return app.mailbox.asked.slice(before).flat()
}
