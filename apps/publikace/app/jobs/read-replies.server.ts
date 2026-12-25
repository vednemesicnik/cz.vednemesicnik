import { logLine } from '@vednemesicnik/server-kit/log-line.ts'

import {
  type BatchReport,
  type DueArchive,
  EXPECTED_REPLY,
  type ReportDecision,
  type ReportedArchive,
} from '../domain/reply-check.ts'
import { storedReplyText } from '../domain/stored-reply.ts'
import type { DriveAccessToken } from '../drive/access-token.server.ts'
import { type ArchiveFiles, archiveConversation } from '../drive/conversation-archive.server.ts'
import { type ConversationPage, conversationHtml } from '../drive/conversation-html.server.ts'
import type { CheckedReply, ReplyCheck, ReplyCheckResult } from '../mail/reply-check.server.ts'

/** One consent the mailbox is asked about, a batch's or a clause's. */
export type ConsentRequest = {
  /** What Drive keeps the conversation under; it outlives a change of `id`. */
  consentId: string
  /** The PDF's name without its hash. */
  fileName: string
  /** What the store knows the request by. */
  id: string
  /** The `Licence`, or `null` when the app knows it is missing. */
  licencesFolderId: string | null
  /** What the PDF says over the conversation; `verifiedNote` only for a consent a person recorded. */
  page: Pick<ConversationPage, 'facts' | 'heading'> & { verifiedNote: string }
  sender: string
  subjectContains: string[]
  subjectPrefix: string
  subjectTag: string
}

/** Where the replies of one kind of consents are written. */
export type RepliesStore = {
  record(
    id: string,
    report: BatchReport,
    at: Temporal.Instant,
  ): Promise<ReportDecision['answer'] | null>
  recordReplies(
    reports: ReadonlyMap<string, BatchReport>,
    at: Temporal.Instant,
  ): Promise<DueArchive[]>
}

export type RepliesDependencies = {
  /** Drive for one run; once `signal` aborts, every call of it ends. */
  archiveFiles(accessToken: string, signal: AbortSignal): ArchiveFiles
  now: () => Temporal.Instant
  replyCheck: ReplyCheck
  token(): Promise<DriveAccessToken>
}

/** The part of a run the reading may use. */
export type RepliesRun = {
  /** Whether there is time to begin another archive. */
  hasTime(): boolean
  /** The job and what it calls one request, for the log. */
  log: { job: string; request: string }
  /** Cuts off every call still going on. */
  signal: AbortSignal
}

/** How long a PDF nobody consents to any more may take to go to the bin. */
const BIN_LIMIT_MS = 20_000

/**
 * Asks the mailbox what came to the requests, writes down every reply, and files the conversation
 * of each consent in `Licence`. What a reply means is `decideReport`'s; a request the mailbox could
 * not be asked about changes nothing and is asked for again, as is everything a run its process
 * died in did not get to.
 *
 * The replies are written before anything is archived, so none waits for Drive. A consent whose
 * archive fails says so on its own row, and is no failure of the run; what the time did not reach
 * waits for the next one.
 *
 * @returns What the run fails with, or `null`.
 */
export async function readReplies(
  { archiveFiles, now, replyCheck, token }: RepliesDependencies,
  store: RepliesStore,
  requests: readonly ConsentRequest[],
  { hasTime, log, signal }: RepliesRun,
): Promise<string | null> {
  if (requests.length === 0) return null
  let answer = await replyCheck.ask(requests.map(checkItem), signal)
  if (!answer.ok) return `Reply check failed: ${answer.error}`
  let { results } = answer

  let reports = new Map(
    requests.map(({ id }) => [id, reportOf(results.get(id) ?? { state: 'failed' }, null)]),
  )
  let failed = requests.filter(({ id }) => reports.get(id)?.state === 'failed')
  if (failed.length > 0) {
    let some = failed.slice(0, 5).map(({ id }) => id)
    console.warn(
      `[jobs] ${log.job}: ${failed.length} of ${requests.length} could not be checked, ${some.join(', ')}`,
    )
  }
  let due = await store.recordReplies(reports, now())
  /* The checker answered and read nothing, which is no reading for the screens to report. */
  if (failed.length === requests.length) {
    return `Reply check failed: no ${log.request} could be checked`
  }
  if (due.length === 0) return null

  let access = await token()
  if (!access.ok) return `No access to Drive: ${access.reason}`
  let files = archiveFiles(access.accessToken, signal)
  let byId = new Map(requests.map((request) => [request.id, request]))
  let unfinished = 0
  for (let { id, isVerified } of due) {
    let request = byId.get(id)
    let checked = results.get(id)
    if (request === undefined || checked === undefined || !('reply' in checked)) continue
    if (!hasTime()) {
      unfinished += 1
      continue
    }
    let archive = await fileConsent(files, request, checked, isVerified, now())
    if ('error' in archive) {
      /* Cut off by the run's own time, which says nothing about the consent. */
      if (signal.aborted) {
        unfinished += 1
        continue
      }
      console.error(`[jobs] ${log.job}, ${log.request} ${id}: ${logLine(archive.error)}`)
    }
    let recorded = await store.record(id, reportOf(checked, archive), now())
    if (recorded === 'accepted' || !('fileId' in archive)) continue
    /* Taken back while it was being archived. The bin has a time of its own: the run's may be up. */
    let bin = archiveFiles(access.accessToken, AbortSignal.timeout(BIN_LIMIT_MS))
    if (!(await bin.trash(archive.fileId))) {
      console.error(
        `[jobs] ${log.job}, ${log.request} ${id}: its PDF ${archive.fileId} was not moved to the bin`,
      )
    }
  }
  if (unfinished > 0) {
    console.warn(`[jobs] ${log.job} out of time: ${unfinished} wait for the next run`)
  }
  return null
}

function checkItem(request: ConsentRequest) {
  let { id: key, sender, subjectContains, subjectPrefix, subjectTag } = request
  return { expectedReply: EXPECTED_REPLY, key, sender, subjectContains, subjectPrefix, subjectTag }
}

function reportOf(result: ReplyCheckResult, archive: ReportedArchive | null): BatchReport {
  if (!('reply' in result)) return result
  let { reply, state } = result
  return { archive, reply: { ...reply, text: storedReplyText(reply.text) }, state }
}

/** Files one consent. Never throws, so no mail, whatever is in it, stops the ones after it. */
async function fileConsent(
  files: ArchiveFiles,
  { consentId, fileName, licencesFolderId, page }: ConsentRequest,
  { messages, reply }: CheckedReply,
  isVerified: boolean,
  madeAt: Temporal.Instant,
): Promise<ReportedArchive> {
  try {
    let { facts, heading, verifiedNote } = page
    let note = isVerified ? verifiedNote : null
    let html = conversationHtml({ facts, heading, madeAt, messages, note })
    if (html === null) return { error: 'The conversation is too long to be filed.' }
    return await archiveConversation(files, {
      consentId,
      fileName,
      folderId: licencesFolderId,
      html,
      replyMessageId: reply.messageId,
    })
  } catch (error) {
    /* Its message may quote the mail, so only what kind of an error it was. */
    let kind = error instanceof Error ? error.name : 'unknown'
    return { error: `The conversation could not be filed: ${kind}.` }
  }
}
