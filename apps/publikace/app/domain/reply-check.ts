/**
 * What a run of a reply check reports about one consent request, and what that does to it: a
 * batch of artworks (cz.vednemesicnik.publikace#31) or an author's clause of a final version (cz.vednemesicnik.publikace#89), which are decided alike.
 *
 * The latest reply comes from `SCRIPT__Mail__Reply_Check`, and the conversation goes into the
 * article's `Licence` where it may. The app keeps the reply's own text and the IDs; Gmail and the
 * PDF keep the conversation.
 */

import { type BatchStatus, mayArchive } from './artwork.ts'
import { RUN_LIMIT_MINUTES } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import type { ExactTimes } from '@vednemesicnik/server-kit/jobs/job-schedule.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** The job of the reply check, as `job_runs` names it, and what a person reads of it (`14d`). */
export const REPLY_CHECK_JOB = 'artwork-replies'
export const REPLY_CHECK_JOB_NAME = tied`Odpovědi k obrazovým dílům`
export const REPLY_CHECK_SUMMARY = tied`přečte „Souhlasím“ k licencím, archivuje`

/** A failed run may have written the replies down and archived none of them. */
export const REPLY_CHECK_FAILED_CALLOUT = tied`Úloha skončila s chybou. Možná se nepodařilo přečíst všechny odpovědi nebo uložit všechny konverzace se souhlasem.`
export const REPLY_CHECK_FAILED_EVENT = tied`Skončila s chybou`
export const REPLY_CHECK_BANNER = tied`Odpovědi k obrazovým dílům se teď v aplikaci nepromítají do stavu děl.`

/**
 * Every half an hour, so that somebody who waits for a provider's consent sees it the same hour. Ten
 * minutes after the digests, which start on the hour, and before the print handoff at half past,
 * which copies the artworks the consent let through; no job then starts while another may still run.
 */
export const REPLY_CHECK_TIMES: ExactTimes = { every: 30, offset: 10, unit: 'minute' }

/** The word Reply_Check compares the reply with, as the consent e-mail asks for it. */
export const EXPECTED_REPLY = 'Souhlasím'

/**
 * A batch a run of `SCRIPT__Publication__Artwork_Replies` took this recently is left to it: the
 * script may still be archiving its consent when the app that replaces it starts.
 */
export const CLAIM_MINUTES = RUN_LIMIT_MINUTES

/** The batches one run asks about, as many as one Reply_Check request carries. */
export const CLAIM_LIMIT = 100

/** More than any reply a person writes, and the most the queue will quote. */
export const REPLY_TEXT_LIMIT = 10_000

export type ReplyState = 'failed' | 'no_reply' | 'other_reply' | 'reply_matches'

export type ReportedReply = {
  messageId: string
  receivedAt: Temporal.Instant
  text: string
  threadId: string
}

export type ReportedArchive = { fileId: string } | { error: string }

export type BatchReport =
  | { state: 'failed' }
  | { state: 'no_reply' }
  | { archive: ReportedArchive | null; reply: ReportedReply; state: 'other_reply' }
  | { archive: ReportedArchive | null; reply: ReportedReply; state: 'reply_matches' }

/** A consent whose conversation belongs in `Licence` and is not there yet. */
export type DueArchive = {
  /** Of the batch, or the key of the clause. */
  id: string
  /** Whether it is a consent because a person said so (_Je to souhlas_). */
  isVerified: boolean
}

/** What a report reads of the request it is about: a clause passes `discardedAt: null`. */
export type ConsentStatus = Pick<
  BatchStatus,
  'approvedAt' | 'consentVerifiedAt' | 'discardedAt' | 'isExactConsent' | 'replyMessageId'
>

/** What changes on the batch or the clause. Every field left out stays as it is. */
export type BatchPatch = {
  approved?: { at: Temporal.Instant; fileId: string }
  archiveFailed?: { at: Temporal.Instant; error: string }
  checkedAt?: Temporal.Instant
  /** A newer reply: the decision and the failed archive were about the one before it. */
  isDecisionReset?: true
  reply?: ReportedReply & { isExactConsent: boolean }
}

export type ReportDecision = {
  /** `superseded`: the archived consent was taken back meanwhile, so its PDF goes to the bin. */
  answer: 'accepted' | 'superseded'
  patch: BatchPatch
}

/** Reply_Check could not tell there was a reply, so the decision of a person has nothing to archive. */
export const NO_CONVERSATION_ERROR =
  'Konverzace s odpovědí poskytovatele nebyla nalezena. Souhlas nelze archivovat.'

/**
 * Decides what one report does, on the batch as it stands now, not as it was when the job asked
 * about it: a _Vrátit_ that came in between wins over the archive.
 *
 * A reply with a message the batch has not seen goes through _Ke kontrole_ first (`13a`): a
 * _Je to souhlas_ and a failed archive were about the reply before it, so both are dropped, and a
 * retraction is never archived on the strength of an older decision.
 */
export function decideReport(
  batch: ConsentStatus,
  report: BatchReport,
  at: Temporal.Instant,
): ReportDecision {
  if (batch.approvedAt !== null) return { answer: 'accepted', patch: {} }
  /* Asked about, so it waits its turn behind the batches nobody asked about yet. */
  if (report.state === 'failed') return { answer: 'accepted', patch: { checkedAt: at } }
  if (report.state === 'no_reply') {
    if (batch.consentVerifiedAt === null) return { answer: 'accepted', patch: { checkedAt: at } }
    return {
      answer: 'accepted',
      patch: { archiveFailed: { at, error: NO_CONVERSATION_ERROR }, checkedAt: at },
    }
  }

  let isExactConsent = report.state === 'reply_matches'
  let isNewReply = batch.replyMessageId !== null && batch.replyMessageId !== report.reply.messageId
  let patch: BatchPatch = { checkedAt: at, reply: { ...report.reply, isExactConsent } }
  if (isNewReply) patch.isDecisionReset = true
  let isArchivable = mayArchive({
    consentVerifiedAt: isNewReply ? null : batch.consentVerifiedAt,
    discardedAt: batch.discardedAt,
    isExactConsent,
  })

  if (report.archive === null) return { answer: 'accepted', patch }
  if ('fileId' in report.archive) {
    if (!isArchivable) return { answer: 'superseded', patch }
    return {
      answer: 'accepted',
      patch: { ...patch, approved: { at, fileId: report.archive.fileId } },
    }
  }
  if (!isArchivable) return { answer: 'accepted', patch }
  return {
    answer: 'accepted',
    patch: { ...patch, archiveFailed: { at, error: report.archive.error } },
  }
}
