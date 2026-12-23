import { logLine } from '@vednemesicnik/server-kit/log-line.ts'
import {
  isPermanentRefusal,
  type MailAttachment,
  type Mailer,
} from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import type {
  ArticleApprovalsStore,
  ClauseSending,
  ClauseToSend,
} from '../data/article-approvals.server.ts'
import type { ClauseOutcome } from '../domain/approvals.ts'
import type { DriveAccessToken } from '../drive/access-token.server.ts'
import type { ReadFinalVersionPdf } from '../drive/final-version-pdf.server.ts'
import { approvalEmail } from '../mail/approval-email.server.ts'
import { licenceAttachment } from '../mail/consent-email.server.ts'

export type SendingDependencies = {
  approvals: Pick<
    ArticleApprovalsStore,
    'hasToSend' | 'isStillToSend' | 'recordSendings' | 'takeToSend'
  >
  /** Waits long enough for an e-mail with a PDF. */
  mailer: Mailer
  now: () => Temporal.Instant
  /** Drive for one run; once `signal` aborts, every call of it ends. */
  readPdf(accessToken: string, signal: AbortSignal): ReadFinalVersionPdf
  token(): Promise<DriveAccessToken>
  /** When each e-mail the Mailer did not confirm was tried, by its `sendKey`, from run to run. */
  unconfirmed: Map<string, Temporal.Instant>
}

/**
 * How long an unconfirmed e-mail rests before its second try. The Mailer remembers a key only once
 * the e-mail went, and Apps Script lets a call run for six minutes after the app stopped waiting:
 * a second try that overtook it would send a second copy.
 */
const UNCONFIRMED_REST = Temporal.Duration.from({ minutes: 10 })

/** The part of a run the sending may use. */
export type SendingRun = {
  at: Temporal.Instant
  /** Whether there is time to send another e-mail. */
  canBegin(): boolean
  signal: AbortSignal
}

type HeldPdf =
  | { attachment: MailAttachment; kind: 'read' }
  | { error: string; kind: 'unusable' }
  | { kind: 'unavailable' }

/**
 * `waits` and `unconfirmed` write nothing, so a later run sends the clause under the same key.
 * `unconfirmed` is the Mailer's first failure; only the second is written down as one.
 */
type Attempt =
  | ClauseOutcome
  | { error: string; kind: 'unconfirmed' }
  | { kind: 'dropped' }
  | { kind: 'waits' }

/**
 * Sends each clause _K odeslání_ to its author with the final version's PDF, one at a time.
 *
 * What became of the e-mails is written down together at the end. A run its process dies in writes
 * nothing, and the next one sends the same clauses under the same keys, which the Mailer answers
 * as sent without sending: nobody gets one twice.
 *
 * One PDF is in memory at a time. The authors of an article come one after another, so it is read
 * once for all of them.
 *
 * @returns What the run fails with, or `null`.
 */
export async function sendClauses(
  { approvals, mailer, now, readPdf, token, unconfirmed }: SendingDependencies,
  { at, canBegin, signal }: SendingRun,
): Promise<string | null> {
  if (!(await approvals.hasToSend(at))) return null
  /* Before the clauses are taken, which ends _Zrušit finální verzi_: without Drive nothing goes. */
  let access = await token()
  if (!access.ok) return `No access to Drive: ${access.reason}`
  let clauses = await approvals.takeToSend(at)
  let read = readPdf(access.accessToken, signal)

  let held: HeldPdf = { kind: 'unavailable' }
  let heldId: string | null = null
  let sendings: ClauseSending[] = []
  let toTryAgain: string[] = []
  let waiting = 0
  let unread = 0
  try {
    for (let clause of clauses) {
      if (!canBegin()) {
        waiting += 1
        continue
      }
      if (clause.pdfFileId !== heldId) {
        /* Let go first, so that two are never held at once. */
        held = { kind: 'unavailable' }
        heldId = clause.pdfFileId
        held = await holdPdf(read, clause)
      }
      let attempt = await send(clause, held)
      if (attempt.kind === 'dropped') continue
      if (attempt.kind === 'waits') {
        waiting += 1
        if (held.kind === 'unavailable') unread += 1
        continue
      }
      if (attempt.kind === 'unconfirmed') toTryAgain.push(attempt.error)
      if (attempt.kind === 'failed' || attempt.kind === 'unconfirmed') {
        console.error(
          `[jobs] article approvals, clause ${clause.clauseKey}: ${logLine(attempt.error)}`,
        )
      }
      if (attempt.kind === 'unconfirmed') continue
      let { clauseKey, sendKey } = clause
      sendings.push({ clauseKey, outcome: attempt, sendKey })
    }
  } finally {
    await approvals.recordSendings(sendings, now())
  }

  if (waiting > 0) {
    console.warn(`[jobs] article approvals: ${waiting} of ${clauses.length} wait for the next run`)
  }
  let failed = sendings.flatMap(({ outcome }) => (outcome.kind === 'failed' ? [outcome.error] : []))
  let errors = [
    ...(failed.length > 0 ? [`${failed.length} e-mail(s) not sent: ${failed[0]}`] : []),
    ...(toTryAgain.length > 0
      ? [`${toTryAgain.length} e-mail(s) not confirmed, to be tried again: ${toTryAgain[0]}`]
      : []),
    ...(unread > 0 ? [`Drive did not give the PDF of ${unread} e-mail(s)`] : []),
  ]
  return errors.length > 0 ? errors.join('; ') : null

  async function send(clause: ClauseToSend, pdf: HeldPdf): Promise<Attempt> {
    if (pdf.kind === 'unavailable') return { kind: 'waits' }
    if (pdf.kind === 'unusable') return { error: pdf.error, kind: 'failed' }
    if (!canBegin()) return { kind: 'waits' }
    let triedAt = unconfirmed.get(clause.sendKey)
    if (
      triedAt !== undefined &&
      Temporal.Instant.compare(now(), triedAt.add(UNCONFIRMED_REST)) < 0
    ) {
      return { kind: 'waits' }
    }
    let message = approvalEmail({ ...clause, attachment: pdf.attachment })
    if (!(await approvals.isStillToSend(clause))) return { kind: 'dropped' }
    let result = await mailer(message)
    if (!result.ok && !isPermanentRefusal(result) && triedAt === undefined) {
      unconfirmed.set(clause.sendKey, now())
      return { error: result.error, kind: 'unconfirmed' }
    }
    unconfirmed.delete(clause.sendKey)
    return result.ok ? { kind: 'sent' } : { error: result.error, kind: 'failed' }
  }
}

async function holdPdf(read: ReadFinalVersionPdf, clause: ClauseToSend): Promise<HeldPdf> {
  let pdf = await read(clause.pdfFileId, clause.pdfHash)
  if (pdf.kind !== 'read') return pdf
  return { attachment: licenceAttachment(clause.pdfHash, pdf.bytes), kind: 'read' }
}
