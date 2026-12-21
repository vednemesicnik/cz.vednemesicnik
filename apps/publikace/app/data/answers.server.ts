import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { answerIdempotencyKey, type AnswerKind, isInFlight } from '../domain/answer.ts'
import { APPROVAL_SUBJECT_PREFIX, clauseState, type ClauseStatus } from '../domain/approvals.ts'
import { batchState, consentSubject, type HolderName } from '../domain/artwork.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import {
  articleClauses,
  articles,
  artworkBatches,
  type ArtworkBatchesRow,
  artworkGroups,
  consentAnswers,
  type ConsentAnswersRow,
  finalVersions,
  issues,
} from './schema.generated.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The answers from _Ke kontrole_ to a provider's or an author's reply (`13d`–`13f`,
 * `20261202120000_consent_answers`). A batch and a clause are answered the same way and differ
 * only in which row holds the reply and who it goes to.
 */

/** The card an answer is about. */
export type AnswerTarget = { id: string; kind: AnswerKind }

export type AnswerRow = {
  editorEmail: string
  editorName: string
  failedAt: Temporal.Instant | null
  id: string
  idempotencyKey: string
  inReplyToMessageId: string
  refusedAt: Temporal.Instant | null
  replyReceivedAt: Temporal.Instant
  replyText: string
  sentAt: Temporal.Instant | null
  signatureName: string | null
  startedAt: Temporal.Instant
  target: AnswerTarget
  text: string
}

/** Who the answer goes to and the thread it goes into. */
export type AnswerRecipient = {
  email: string
  issueName: string
  name: string
  /** The subject of the consent request; the Mailer keeps the thread's own, with `Re:`. */
  subject: string
}

/**
 * What asking to send an answer came to. `started` is an answer on record and not yet sent, the
 * new one or one the Mailer did not confirm; each other kind is a reason nothing goes (`13e`):
 *
 * - `newer-reply`: the provider wrote again after the page was drawn;
 * - `taken`: another answer to that message went, `answer` is it;
 * - `locked`: an answer to that message is on record and unsent: one the Mailer did not confirm,
 *   whose text alone may be sent again, or one the post refused for good;
 * - `approved`: an exact „Souhlasím“ came meanwhile, and the job archives it;
 * - `closed`: the issue was closed meanwhile;
 * - `gone`: the card is not in the queue any more, decided meanwhile or a final version that a
 *   newer one replaced (`12s`).
 */
export type StartAnswerOutcome =
  | { answer: AnswerRow; kind: 'started'; recipient: AnswerRecipient }
  | { answer: AnswerRow; kind: 'locked' | 'taken'; recipient: AnswerRecipient }
  /** `recipient` is `null` only for a card that does not exist at all. */
  | { kind: 'approved' | 'closed' | 'gone' | 'newer-reply'; recipient: AnswerRecipient | null }

export type NewAnswer = {
  editor: { displayName: string; email: string }
  /** The reply the card showed, which the answer is to. */
  messageId: string
  signatureName: string | null
  text: string
}

export type AnswerStore = {
  /** The answers of these cards, newest first, by the card's ID. */
  answersOf(kind: AnswerKind, ids: readonly string[]): Promise<Map<string, AnswerRow[]>>
  /** Takes back an answer that never reached the Mailer, as one the daily cap stopped. */
  discard(id: string): Promise<void>
  /** Records what the Mailer said. A sent answer puts the provider on the move (`13e`). */
  mark(id: string, outcome: 'failed' | 'refused' | 'sent', at: Temporal.Instant): Promise<void>
  /**
   * The answer to send again after the Mailer did not confirm it: `started` with the stored
   * answer while the card still waits on that same message, else why not.
   */
  resume(target: AnswerTarget, answerId: string, at: Temporal.Instant): Promise<StartAnswerOutcome>
  /**
   * Puts an answer on record before the Mailer is asked, in one transaction with every check, so
   * two editors or two tabs answering the same message cannot both pass (the unique index).
   */
  start(target: AnswerTarget, answer: NewAnswer, at: Temporal.Instant): Promise<StartAnswerOutcome>
}

function toAnswer(row: ConsentAnswersRow): AnswerRow {
  return {
    editorEmail: row.editor_email,
    editorName: row.editor_name,
    failedAt: optionalInstant(row.failed_at),
    id: row.id,
    idempotencyKey: row.idempotency_key,
    inReplyToMessageId: row.in_reply_to_message_id,
    refusedAt: optionalInstant(row.refused_at),
    replyReceivedAt: Temporal.Instant.from(row.reply_received_at),
    replyText: row.reply_text,
    sentAt: optionalInstant(row.sent_at),
    signatureName: row.signature_name,
    startedAt: Temporal.Instant.from(row.started_at),
    target: targetOf(row),
    text: row.text,
  }
}

/** The card of an answer; the table holds one of the two columns to be set. */
function targetOf({ batch_id, clause_id, id }: ConsentAnswersRow): AnswerTarget {
  if (batch_id !== null) return { id: batch_id, kind: 'artworks' }
  if (clause_id !== null) return { id: clause_id, kind: 'articles' }
  throw new Error(`consent_answers ${id}: neither a batch nor a clause`)
}

/** The columns of `consent_answers` that name the card. */
function ownerOf({ id, kind }: AnswerTarget) {
  return kind === 'articles' ? { batch_id: null, clause_id: id } : { batch_id: id, clause_id: null }
}

/*
 * A card's reply, its state and who the answer goes to, read the same way for both kinds.
 * `isInQueue` is what `13a` holds; `isApproved` an exact „Souhlasím“ the job archives on its own
 * or a conversation it already did.
 */
type Card = {
  isApproved: boolean
  isClosed: boolean
  isInQueue: boolean
  issueName: string
  recipient: AnswerRecipient
  replyMessageId: string | null
  replyReceivedAt: Temporal.Instant | null
  replyText: string
}

/** The article or the group a batch belongs to, `null` once it was removed. */
async function batchHolder(
  database: Database,
  batch: ArtworkBatchesRow,
): Promise<HolderName | null> {
  let isGroup = batch.group_id !== null
  let holder =
    batch.group_id === null
      ? await database.find(articles, batch.article_id ?? '')
      : await database.find(artworkGroups, batch.group_id)
  if (holder === null || holder.removed_at !== null) return null
  return { kind: isGroup ? 'group' : 'article', name: holder.name }
}

async function batchCard(database: Database, id: string): Promise<Card | null> {
  let batch = await database.find(artworkBatches, id)
  if (batch === null || batch.created_at === null) return null
  let holder = await batchHolder(database, batch)
  let issue = await database.find(issues, batch.issue_id)
  if (holder === null || issue === null) return null
  let status = {
    answeredAt: null,
    approvedAt: optionalInstant(batch.approved_at),
    archiveFailedAt: optionalInstant(batch.archive_failed_at),
    consentVerifiedAt: optionalInstant(batch.consent_verified_at),
    discardedAt: optionalInstant(batch.discarded_at),
    isExactConsent: batch.is_exact_consent,
    mailRefusedAt: optionalInstant(batch.mail_refused_at),
    mailSentAt: optionalInstant(batch.mail_sent_at),
    replyMessageId: batch.reply_message_id,
    replyText: batch.reply_text,
  }
  return {
    isApproved:
      status.approvedAt !== null || (status.isExactConsent && status.discardedAt === null),
    isClosed: issue.closed_at !== null,
    isInQueue: batchState(status) === 'review',
    issueName: issue.name,
    recipient: {
      email: batch.provider_email,
      issueName: issue.name,
      name: batch.provider_name,
      subject: consentSubject(holder, issue.name, batch.tag),
    },
    replyMessageId: batch.reply_message_id,
    replyReceivedAt: optionalInstant(batch.reply_received_at),
    replyText: batch.reply_text ?? '',
  }
}

async function clauseCard(database: Database, id: string): Promise<Card | null> {
  let clause = await database.find(articleClauses, id)
  if (clause === null) return null
  let version = await database.find(finalVersions, clause.final_version_id)
  let article = await database.find(articles, clause.article_id)
  if (version === null || article === null) return null
  let issue = await database.find(issues, article.issue_id)
  if (issue === null) return null
  let status: ClauseStatus = {
    answeredAt: null,
    approvedAt: optionalInstant(clause.approved_at),
    archiveFailedAt: optionalInstant(clause.archive_failed_at),
    consentVerifiedAt: optionalInstant(clause.consent_verified_at),
    isExactConsent: clause.is_exact_consent,
    replyMessageId: clause.reply_message_id,
    state: clause.state,
  }
  let isStanding = version.cancelled_at === null && version.replaced_at === null
  return {
    isApproved: status.approvedAt !== null || status.isExactConsent,
    isClosed: issue.closed_at !== null,
    isInQueue: isStanding && clauseState(status) === 'review',
    issueName: issue.name,
    recipient: {
      email: clause.author_email,
      issueName: issue.name,
      name: clause.author_name,
      subject: `${APPROVAL_SUBJECT_PREFIX} „${article.name}“ – ${issue.name} [${clause.clause_key}]`,
    },
    replyMessageId: clause.reply_message_id,
    replyReceivedAt: optionalInstant(clause.reply_received_at),
    replyText: clause.reply_text ?? '',
  }
}

function cardOf(database: Database, target: AnswerTarget): Promise<Card | null> {
  return target.kind === 'articles'
    ? clauseCard(database, target.id)
    : batchCard(database, target.id)
}

/** The column that names the card, for the one query that stays in SQL. */
const OWNER_COLUMNS = { articles: sql`clause_id`, artworks: sql`batch_id` } as const

/**
 * Why a card cannot take an answer to `messageId` now, or `null` when it can. Read in order: a
 * closed issue beats everything (`12h`), then a consent the job archives, then a card that left
 * the queue, then a newer reply.
 */
function refusalOf(card: Card | null, messageId: string): StartAnswerOutcome | null {
  if (card === null) return { kind: 'gone', recipient: null }
  let { recipient } = card
  if (card.isClosed) return { kind: 'closed', recipient }
  if (card.isApproved) return { kind: 'approved', recipient }
  if (card.replyMessageId !== null && card.replyMessageId !== messageId) {
    return { kind: 'newer-reply', recipient }
  }
  if (!card.isInQueue) return { kind: 'gone', recipient }
  return null
}

export function createAnswerStore(database: Database): AnswerStore {
  return {
    async answersOf(kind, ids) {
      let byCard = new Map<string, AnswerRow[]>()
      if (ids.length === 0) return byCard
      /* In SQL, because the builder has no `rowid`, which tells two of one moment apart. */
      let result = await database.exec(
        sql`SELECT * FROM consent_answers
            WHERE ${OWNER_COLUMNS[kind]} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
            ORDER BY started_at DESC, rowid DESC`,
      )
      for (let row of readTableRows(consentAnswers, result)) {
        let answer = toAnswer(row)
        byCard.set(answer.target.id, [...(byCard.get(answer.target.id) ?? []), answer])
      }
      return byCard
    },

    async discard(id) {
      await oneAtATime(database, () =>
        database.deleteMany(consentAnswers, {
          where: { failed_at: null, id, refused_at: null, sent_at: null },
        }),
      )
    },

    mark(id, outcome, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let answer = await transaction.find(consentAnswers, id)
          if (answer === null) return
          /* An outcome already final stays: a send that went is not undone by an attempt that
             overlapped it and failed, nor a refusal by one that went. */
          if (answer.sent_at !== null || answer.refused_at !== null) return
          if (outcome === 'sent') {
            await transaction.update(consentAnswers, id, { failed_at: null, sent_at: stamp(at) })
            let answered = {
              answered_at: stamp(at),
              answered_message_id: answer.in_reply_to_message_id,
            }
            let target = targetOf(answer)
            if (target.kind === 'articles') {
              await transaction.update(articleClauses, target.id, answered)
            } else {
              await transaction.update(artworkBatches, target.id, answered)
            }
          } else if (outcome === 'refused') {
            await transaction.update(consentAnswers, id, {
              failed_at: null,
              refused_at: stamp(at),
            })
          } else {
            await transaction.update(consentAnswers, id, { failed_at: stamp(at) })
          }
        }),
      )
    },

    resume(target, answerId, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let row = await transaction.find(consentAnswers, answerId)
          if (row === null) return { kind: 'gone', recipient: null }
          let answer = toAnswer(row)
          if (answer.target.kind !== target.kind || answer.target.id !== target.id) {
            return { kind: 'gone', recipient: null }
          }
          let card = await cardOf(transaction, target)
          let refusal = refusalOf(card, answer.inReplyToMessageId)
          if (refusal !== null || card === null) return refusal ?? { kind: 'gone', recipient: null }
          if (answer.sentAt !== null) return { answer, kind: 'taken', recipient: card.recipient }
          if (answer.refusedAt !== null || isInFlight(answer, at)) {
            return { answer, kind: 'locked', recipient: card.recipient }
          }
          return { answer, kind: 'started', recipient: card.recipient }
        }),
      )
    },

    start(target, input, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let card = await cardOf(transaction, target)
          let refusal = refusalOf(card, input.messageId)
          if (refusal !== null || card === null) return refusal ?? { kind: 'gone', recipient: null }
          let existing = await transaction.findOne(consentAnswers, {
            where: { ...ownerOf(target), in_reply_to_message_id: input.messageId },
          })
          if (existing !== null) {
            let kind = existing.sent_at === null ? ('locked' as const) : ('taken' as const)
            return { answer: toAnswer(existing), kind, recipient: card.recipient }
          }
          let row = await transaction.create(
            consentAnswers,
            {
              ...ownerOf(target),
              editor_email: input.editor.email,
              editor_name: input.editor.displayName,
              id: newRowId(),
              idempotency_key: answerIdempotencyKey(target.kind, target.id, input.messageId),
              in_reply_to_message_id: input.messageId,
              reply_received_at: stamp(card.replyReceivedAt ?? at),
              reply_text: card.replyText,
              signature_name: input.signatureName,
              started_at: stamp(at),
              text: input.text,
            },
            { returnRow: true },
          )
          return { answer: toAnswer(row), kind: 'started', recipient: card.recipient }
        }),
      )
    },
  }
}
