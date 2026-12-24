import type { JobReport } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import { logLine } from '@vednemesicnik/server-kit/log-line.ts'

import type { ArtworkRepliesStore, OpenBatch } from '../data/artwork-replies.server.ts'
import { CONSENT_SUBJECT_PREFIX } from '../domain/artwork.ts'
import {
  type BatchReport,
  EXPECTED_REPLY,
  REPLY_TEXT_LIMIT,
  type ReportedArchive,
} from '../domain/reply-check.ts'
import type { DriveAccessToken } from '../drive/access-token.server.ts'
import { type ArchiveFiles, archiveConversation } from '../drive/conversation-archive.server.ts'
import { conversationHtml } from '../drive/conversation-html.server.ts'
import type {
  CheckedReply,
  ReplyCheck,
  ReplyCheckItem,
  ReplyCheckResult,
} from '../mail/reply-check.server.ts'

export type ArtworkRepliesDependencies = {
  /** Drive for one run; once `signal` aborts, every call of it ends. */
  archiveFiles(accessToken: string, signal: AbortSignal): ArchiveFiles
  now: () => Temporal.Instant
  replies: ArtworkRepliesStore
  replyCheck: ReplyCheck
  token(): Promise<DriveAccessToken>
}

/** How long after its start a run begins to archive another consent. */
const STARTING_LIMIT = Temporal.Duration.from({ minutes: 7 })

/**
 * When every call still going on is cut off, so that a run ends within `RUN_LIMIT_MINUTES` however
 * slowly Google answers.
 */
const CALLS_LIMIT_MS = 9 * 60_000

/** How long a PDF nobody consents to any more may take to go to the bin. */
const BIN_LIMIT_MS = 20_000

/* The PDF's words, the same in every consent archived before. An artwork group is _Článek_ too. */
const PDF_HEADING = 'Souhlas s užitím obrazových děl – konverzace'
const VERIFIED_NOTE = 'Odpověď poskytovatele byla ručně posouzena jako souhlas.'

/**
 * One run of the reply check of artworks: asks the mailbox what the providers answered, writes
 * down every reply, and files the conversation of each consent in `Licence`. What a reply means is
 * `decideReport`'s; a reply the mailbox could not be asked about changes nothing and is asked for
 * again, as is everything a run its process died in did not get to.
 *
 * The replies are written before anything is archived, so none waits for Drive. A consent whose
 * archive fails says so on its batch, and is no failure of the run; what the time did not reach
 * waits for the next one.
 */
export function createArtworkReplies({
  archiveFiles,
  now,
  replies,
  replyCheck,
  token,
}: ArtworkRepliesDependencies): (at: Temporal.Instant) => Promise<JobReport> {
  return async (at) => {
    let deadline = now().add(STARTING_LIMIT)
    let hasTime = () => Temporal.Instant.compare(now(), deadline) < 0
    let signal = AbortSignal.timeout(CALLS_LIMIT_MS)
    let batches = await replies.listOpen(at)
    if (batches.length === 0) return { error: null, summary: null }

    let answer = await replyCheck.ask(batches.map(checkItem), signal)
    if (!answer.ok) return { error: `Reply check failed: ${answer.error}`, summary: null }
    let { results } = answer

    let reports = new Map(
      batches.map(({ id }) => [id, reportOf(results.get(id) ?? { state: 'failed' }, null)]),
    )
    let failed = batches.filter(({ id }) => reports.get(id)?.state === 'failed')
    if (failed.length > 0) {
      let some = failed.slice(0, 5).map(({ id }) => id)
      console.warn(
        `[jobs] artwork replies: ${failed.length} of ${batches.length} could not be checked, ${some.join(', ')}`,
      )
    }
    let due = await replies.recordReplies(reports, now())
    /* The checker answered and read nothing, which is no reading for the screens to report. */
    if (failed.length === batches.length) {
      return { error: 'Reply check failed: no batch could be checked', summary: null }
    }
    if (due.length === 0) return { error: null, summary: null }

    let access = await token()
    if (!access.ok) return { error: `No access to Drive: ${access.reason}`, summary: null }
    let files = archiveFiles(access.accessToken, signal)
    let byId = new Map(batches.map((batch) => [batch.id, batch]))
    let unfinished = 0
    for (let { batchId, isVerified } of due) {
      let batch = byId.get(batchId)
      let checked = results.get(batchId)
      if (batch === undefined || checked === undefined || !('reply' in checked)) continue
      if (!hasTime()) {
        unfinished += 1
        continue
      }
      let archive = await fileConsent(files, batch, checked, isVerified, now())
      if ('error' in archive) {
        /* Cut off by the run's own time, which says nothing about the consent. */
        if (signal.aborted) {
          unfinished += 1
          continue
        }
        console.error(`[jobs] artwork replies, batch ${batchId}: ${logLine(archive.error)}`)
      }
      let recorded = await replies.record(batchId, reportOf(checked, archive), now())
      if (recorded === 'accepted' || !('fileId' in archive)) continue
      /* Taken back while it was being archived. The bin has a time of its own: the run's may be up. */
      let bin = archiveFiles(access.accessToken, AbortSignal.timeout(BIN_LIMIT_MS))
      if (!(await bin.trash(archive.fileId))) {
        console.error(
          `[jobs] artwork replies, batch ${batchId}: its PDF ${archive.fileId} was not moved to the bin`,
        )
      }
    }
    if (unfinished > 0) {
      console.warn(`[jobs] artwork replies out of time: ${unfinished} wait for the next run`)
    }
    return { error: null, summary: null }
  }
}

function checkItem(batch: OpenBatch): ReplyCheckItem {
  return {
    expectedReply: EXPECTED_REPLY,
    key: batch.id,
    sender: batch.providerEmail,
    /* The name the request went under, which a rename since does not change. */
    subjectContains: [batch.requestName],
    subjectPrefix: CONSENT_SUBJECT_PREFIX,
    subjectTag: batch.tag,
  }
}

function reportOf(result: ReplyCheckResult, archive: ReportedArchive | null): BatchReport {
  if (!('reply' in result)) return result
  let { reply, state } = result
  return { archive, reply: { ...reply, text: reply.text.slice(0, REPLY_TEXT_LIMIT) }, state }
}

/** Files one consent. Never throws, so no mail, whatever is in it, stops the ones after it. */
async function fileConsent(
  files: ArchiveFiles,
  batch: OpenBatch,
  checked: CheckedReply,
  isVerified: boolean,
  madeAt: Temporal.Instant,
): Promise<ReportedArchive> {
  try {
    let html = pdfPage(batch, checked, isVerified, madeAt)
    if (html === null) return { error: 'The conversation is too long to be filed.' }
    return await archiveConversation(files, {
      consentId: batch.id,
      fileName: `${batch.providerName} - obrazová díla`,
      folderId: batch.licencesFolderId,
      html,
      replyMessageId: checked.reply.messageId,
    })
  } catch (error) {
    /* Its message may quote the mail, so only what kind of an error it was. */
    let kind = error instanceof Error ? error.name : 'unknown'
    return { error: `The conversation could not be filed: ${kind}.` }
  }
}

function pdfPage(
  batch: OpenBatch,
  { messages }: CheckedReply,
  isVerified: boolean,
  madeAt: Temporal.Instant,
): string | null {
  return conversationHtml({
    facts: [
      { label: 'Poskytovatel', value: batch.providerName },
      { label: 'E-mail', value: batch.providerEmail },
      { label: 'Článek', value: batch.holder.name },
    ],
    heading: PDF_HEADING,
    madeAt,
    messages,
    note: isVerified ? VERIFIED_NOTE : null,
  })
}
