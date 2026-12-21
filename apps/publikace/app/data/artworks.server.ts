import type { Database, DataManipulationResult } from 'remix/data-table'
import { and, eq, gte, inList, isNull, notNull, or, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { readRow, readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import type { ArtworkCounts, ArtworkState, BatchStatus, HolderName } from '../domain/artwork.ts'
import { batchState, batchTag, isWaiting, NO_ARTWORKS } from '../domain/artwork.ts'
import type { ApprovedCount } from '../domain/issue.ts'
import {
  type BatchReport,
  CLAIM_LIMIT,
  CLAIM_MINUTES,
  decideReport,
} from '../domain/reply-check.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { summarize, type WaitingSummary } from '../domain/waiting-summary.ts'
import { answeredAtOf, applyConsentPatch } from './consent-patch.server.ts'
import {
  articles,
  artworkBatches,
  type ArtworkBatchesRow,
  artworkGroups,
  artworks,
  type ArtworksRow,
  issues,
} from './schema.generated.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * Artworks in the app's database, the source of truth for them, and the batches that send them.
 *
 * An upload is a row the moment Drive has stored its file, and belongs to the page that uploaded
 * it (its form key) until a batch takes it. A batch is written before Drive is asked for its
 * licences and keeps each licence's IDs the moment Drive returns them, so a failed one knows what
 * to put in the bin (`11c`). Only a committed batch is one; nothing else reads an attempt.
 */

export type ArtworkRow = {
  /** The article the upload belongs to, or `null` for a group's (`groupId`). */
  articleId: string | null
  author: string | null
  batchId: string | null
  driveFileId: string
  formKey: string
  groupId: string | null
  id: string
  isReadable: boolean
  licenceDocId: string | null
  licenceFileId: string | null
  licenceHash: string | null
  linkId: string
  mimeType: string
  originalName: string
  position: number | null
  removedAt: Temporal.Instant | null
  size: number
  source: string | null
  storedName: string
  uploadKey: string
  uploadedAt: Temporal.Instant
}

export type BatchRow = BatchStatus & {
  /** The article the batch was sent to, or `null` for a group's (`groupId`). */
  articleId: string | null
  archiveError: string | null
  /** The batch's artworks in their order. */
  artworks: ArtworkRow[]
  checkedAt: Temporal.Instant | null
  claimedAt: Temporal.Instant | null
  claimKey: string | null
  cleanupAt: Temporal.Instant | null
  consentFileId: string | null
  consentVerifiedByEmail: string | null
  consentVerifiedByName: string | null
  createdAt: Temporal.Instant | null
  formKey: string
  groupId: string | null
  id: string
  issueId: string
  linkId: string
  mailFailedAt: Temporal.Instant | null
  providerEmail: string
  providerName: string
  replyReceivedAt: Temporal.Instant | null
  replyThreadId: string | null
  startedAt: Temporal.Instant
  tag: string
}

/**
 * The article or the group a listed batch belongs to: its name, and its folder and `Licence`, which
 * the Evidence names. The folders are `null` where a listing does not read them.
 */
export type ListedHolder = HolderName & {
  folderId: string | null
  /** The holder's ID under its own kind: an article's or a group's. */
  id: string
  licencesFolderId: string | null
}

/** A batch as the issue's detail lists it, with the article or the group it belongs to. */
export type ListedBatch = BatchRow & { createdAt: Temporal.Instant; holder: ListedHolder }

/** A batch handed to a run of the reply check, with what the archived PDF says and where it goes. */
export type ClaimedBatch = ListedBatch & {
  issueName: string
  /**
   * `null` when the article's or the group's `Licence` was found missing: the job then reports a
   * failed archive.
   */
  licencesFolderId: string | null
  /**
   * The name the batch's request was last sent under, which its subject carries; the holder's name
   * for a batch sent before the app kept it.
   */
  requestName: string
}

/** A card of _Ke kontrole_: a batch with the article and issue it belongs to. */
export type QueuedBatch = ListedBatch & { issueName: string }

export type ReportAnswer = 'accepted' | 'superseded' | 'unknown'

/** What an upload or a batch goes to: one article or one group, never both. */
export type HolderRef = { articleId: string; groupId?: null } | { articleId: null; groupId: string }

export type NewUpload = HolderRef & {
  at: Temporal.Instant
  driveFileId: string
  formKey: string
  isReadable: boolean
  linkId: string
  mimeType: string
  originalName: string
  size: number
  storedName: string
  uploadKey: string
}

/**
 * A batch whose article or group was removed while its page was sending (`12z`, `12f`). Thrown
 * rather than answered, as every other failure of `startBatch` is, because only the page's send
 * meets it.
 */
export class HolderRemovedError extends Error {
  constructor() {
    super('The article or group of the batch was removed.')
    this.name = 'HolderRemovedError'
  }
}

export type NewBatch = HolderRef & {
  artworks: readonly { author: string; id: string; source: string }[]
  at: Temporal.Instant
  formKey: string
  issueId: string
  linkId: string
  provider: { email: string; name: string }
}

export type ArtworkStore = {
  /** Every batch attempt left uncommitted, for the cleanup at startup. */
  abandonedBatches(): Promise<BatchRow[]>
  addUpload(upload: NewUpload): Promise<ArtworkRow>
  /**
   * Committed batches per issue: how many artworks, how many of them are _Schváleno_ (`01b`) and
   * how many wait on the editors.
   */
  countsByIssue(): Promise<Map<string, ApprovedCount & { waiting: number }>>
  /**
   * The artworks of the issue's committed batches per article, by their state (`12a`). A group's
   * batches are not here: the group's row counts them itself.
   */
  countsByArticle(issueId: string): Promise<Map<string, ArtworkCounts>>
  commitBatch(id: string, at: Temporal.Instant): Promise<BatchRow>
  /**
   * Removes a failed attempt whose licences are in the bin. Its artworks go back to their page,
   * unsent and without the fields the attempt gave them.
   */
  discardAttempt(id: string): Promise<void>
  /**
   * The editors discarded a committed batch: it stays as a record, its files are in the bin. Only
   * while it is neither approved nor has a consent recorded by _Je to souhlas_; otherwise it
   * answers which of them came meanwhile and writes nothing (`12o`).
   */
  discardBatch(
    id: string,
    at: Temporal.Instant,
  ): Promise<'approved' | 'discarded' | 'gone' | 'verified'>
  /**
   * How many of the article's or group's batches are discarded, and whether a reply to one of them
   * waits in _Ke kontrole_: what the dialogs of `12z` and `12f` say before the app stops reading
   * those replies.
   */
  discardedOf(holder: HolderRef): Promise<{ count: number; isReplyWaiting: boolean }>
  /** Uploads never sent and never removed, uploaded before a moment (`21d`, 24 hours). */
  expiredUploads(before: Temporal.Instant): Promise<ArtworkRow[]>
  findBatch(id: string): Promise<BatchRow | null>
  findBatchByFormKey(formKey: string): Promise<BatchRow | null>
  findUpload(id: string): Promise<ArtworkRow | null>
  /** The issue's committed batches the editors have not discarded, newest first. */
  listByIssue(issueId: string): Promise<ListedBatch[]>
  markForCleanup(id: string, at: Temporal.Instant): Promise<void>
  /**
   * The Mailer's answer to a batch's request. `sent` is final; `refused` is the Mailer refusing it
   * for good, `failed` a request it never confirmed.
   */
  markMail(id: string, outcome: 'failed' | 'refused' | 'sent', at: Temporal.Instant): Promise<void>
  markRemoved(id: string, at: Temporal.Instant): Promise<void>
  /**
   * The name of the article or group the request is about to go under, before every sending: the
   * reply check looks for it in the subject after the holder is renamed (cz.vednemesicnik.publikace#152).
   */
  recordRequestName(id: string, name: string): Promise<void>
  /** Batch attempts whose cleanup failed, safe to take while other requests run. */
  pendingCleanups(): Promise<BatchRow[]>
  /**
   * The distinct addresses a link's batches went to since a moment, in lower case, those still
   * making their licences included, so sends in parallel cannot pass the limit of five. A failed
   * attempt's row is gone and no longer counts.
   */
  recipientsSince(linkId: string, since: Temporal.Instant): Promise<string[]>
  /** Batches through a link since a moment, under way or committed: what the limit counts. */
  recentBatches(linkId: string, since: Temporal.Instant): Promise<number>
  setLicenceDoc(artworkId: string, docId: string): Promise<void>
  setLicenceFile(artworkId: string, fileId: string, hash: string): Promise<void>
  /**
   * The batch for this form key, created unless it exists; `isNew` says which. A new one takes the
   * artworks named, with their order, author and source, in the same transaction.
   */
  /**
   * Throws `HolderRemovedError` when the batch's article or group was removed after its link was
   * read.
   */
  startBatch(batch: NewBatch): Promise<{ batch: BatchRow; isNew: boolean }>
  /** The page's uploads not yet in a batch and not removed, in upload order. */
  unsentByForm(formKey: string): Promise<ArtworkRow[]>
  /** Every upload stored through a link since a moment: what the cap of sixty counts. */
  uploadsSince(linkId: string, since: Temporal.Instant): Promise<number>

  /**
   * Takes the batches a run of the reply check asks about, under the run's key: committed, not
   * yet approved, in an issue that is not closed, _Chyba_ and discarded ones included (`01b`),
   * and not claimed by another run in the last `CLAIM_MINUTES`. The least recently checked first.
   * A batch of a removed article is never asked about: its reply stays in `publikace@` (`12z`).
   */
  claimForReplyCheck(runKey: string, at: Temporal.Instant): Promise<ClaimedBatch[]>
  /** What one report does to a batch the run claimed; `unknown` for one it did not. */
  recordReport(
    runKey: string,
    batchId: string,
    report: BatchReport,
    at: Temporal.Instant,
  ): Promise<ReportAnswer>
  /**
   * _Je to souhlas_ on the reply the card showed, `replyMessageId`; `false` when the batch is not
   * in _Ke kontrole_ any more, its issue was closed, or a newer reply arrived meanwhile.
   */
  verifyConsent(
    id: string,
    replyMessageId: string,
    editor: { displayName: string; email: string },
    at: Temporal.Instant,
  ): Promise<boolean>
  /**
   * _Vrátit_ until the job archives (`13b`); `false` once it has or failed to, or with nothing to
   * take back. Any editor-in-chief may, as any may decide.
   */
  undoVerification(id: string): Promise<boolean>
  /**
   * The cards of _Ke kontrole_, the oldest reply first, and the batch `including` names where it
   * stands, decided, approved or in a closed issue: the card just decided or answered keeps its
   * place until the next load (`13b`, `13e`).
   */
  reviewQueue(including?: string): Promise<QueuedBatch[]>
  /** How many cards _Ke kontrole_ has, for the panel. */
  reviewCount(): Promise<number>
  /**
   * `reviewCount()` and since when the oldest of those cards waits: its reply, or the failed
   * archive of a batch that has none, for Portál.
   */
  reviewSummary(): Promise<WaitingSummary>
}

/** The columns that name the article or the group of an upload or a batch. */
function holderColumns(holder: HolderRef) {
  return { article_id: holder.articleId, group_id: holder.groupId ?? null }
}

function toArtwork(row: ArtworksRow): ArtworkRow {
  return {
    articleId: row.article_id,
    author: row.author,
    batchId: row.batch_id,
    driveFileId: row.drive_file_id,
    formKey: row.form_key,
    groupId: row.group_id,
    id: row.id,
    isReadable: row.is_readable,
    licenceDocId: row.licence_doc_id,
    licenceFileId: row.licence_file_id,
    licenceHash: row.licence_hash,
    linkId: row.link_id,
    mimeType: row.mime_type,
    originalName: row.original_name,
    position: row.position,
    removedAt: optionalInstant(row.removed_at),
    size: row.size,
    source: row.source,
    storedName: row.stored_name,
    uploadKey: row.upload_key,
    uploadedAt: Temporal.Instant.from(row.uploaded_at),
  }
}

function toBatch(row: ArtworkBatchesRow, artworksOfBatch: ArtworkRow[]): BatchRow {
  return {
    answeredAt: answeredAtOf(row),
    approvedAt: optionalInstant(row.approved_at),
    archiveError: row.archive_error,
    archiveFailedAt: optionalInstant(row.archive_failed_at),
    articleId: row.article_id,
    artworks: artworksOfBatch,
    checkedAt: optionalInstant(row.checked_at),
    claimedAt: optionalInstant(row.claimed_at),
    claimKey: row.claim_key,
    cleanupAt: optionalInstant(row.cleanup_at),
    consentFileId: row.consent_file_id,
    consentVerifiedAt: optionalInstant(row.consent_verified_at),
    consentVerifiedByEmail: row.consent_verified_by_email,
    consentVerifiedByName: row.consent_verified_by_name,
    createdAt: optionalInstant(row.created_at),
    discardedAt: optionalInstant(row.discarded_at),
    formKey: row.form_key,
    groupId: row.group_id,
    id: row.id,
    isExactConsent: row.is_exact_consent,
    issueId: row.issue_id,
    linkId: row.link_id,
    mailFailedAt: optionalInstant(row.mail_failed_at),
    mailRefusedAt: optionalInstant(row.mail_refused_at),
    mailSentAt: optionalInstant(row.mail_sent_at),
    providerEmail: row.provider_email,
    providerName: row.provider_name,
    replyMessageId: row.reply_message_id,
    replyReceivedAt: optionalInstant(row.reply_received_at),
    replyText: row.reply_text,
    replyThreadId: row.reply_thread_id,
    startedAt: Temporal.Instant.from(row.started_at),
    tag: row.tag,
  }
}

/**
 * The committed batches of a query as the listings give them, with their article or group. Every
 * such query selects `b.*` and joins the batch's holder the same way:
 *
 *   LEFT JOIN articles ar ON ar.id = b.article_id LEFT JOIN artwork_groups g ON g.id = b.group_id
 *
 * for `coalesce(ar.name, g.name) AS holder_name` and, in the same way or `NULL` where the listing
 * needs none, `holder_folder_id` and `holder_licences_folder_id`.
 */
async function listed(database: Database, result: DataManipulationResult): Promise<ListedBatch[]> {
  let batches = await withArtworks(database, readTableRows(artworkBatches, result))
  return (result.rows ?? []).flatMap((row, index) => {
    let batch = batches[index]
    if (batch === undefined) return []
    let joined = readRow('artwork_batches', row)
    return {
      ...batch,
      createdAt: joined.stamp('created_at'),
      holder: {
        folderId: joined.optionalText('holder_folder_id'),
        id: joined.text(batch.groupId === null ? 'article_id' : 'group_id'),
        kind: batch.groupId === null ? ('article' as const) : ('group' as const),
        licencesFolderId: joined.optionalText('holder_licences_folder_id'),
        name: joined.text('holder_name'),
      },
    }
  })
}

/**
 * What _Ke kontrole_ holds: a reply that waits on the editors-in-chief, and a consent whose
 * archive failed (`13c`). Chosen by `batchState`, so the queue, the panel and `12a` agree.
 */
function isQueued(batch: BatchRow): boolean {
  let state = batchState(batch)
  return state === 'review' || (state === 'error' && batch.archiveFailedAt !== null)
}

/*
 * The batches that could be in the queue; `isQueued` decides. The batch `including` names comes
 * whatever it is now, approved or in a closed issue: an answer that met either stays on its card
 * until the next load (`13e`). In SQL, for the left joins and the order by an expression.
 */
function queueCandidates(including: string | null) {
  return sql`SELECT b.*, coalesce(ar.name, g.name) AS holder_name, NULL AS holder_folder_id,
      NULL AS holder_licences_folder_id, i.name AS issue_name
    FROM artwork_batches b
    LEFT JOIN articles ar ON ar.id = b.article_id
    LEFT JOIN artwork_groups g ON g.id = b.group_id
    JOIN issues i ON i.id = b.issue_id
    WHERE b.created_at IS NOT NULL AND (ar.id IS NULL OR ar.removed_at IS NULL)
      AND (g.id IS NULL OR g.removed_at IS NULL)
      AND (b.id = ${including} OR (
      b.approved_at IS NULL AND i.closed_at IS NULL
      AND (b.reply_message_id IS NOT NULL OR b.archive_failed_at IS NOT NULL)))
    ORDER BY coalesce(b.reply_received_at, b.archive_failed_at), b.rowid`
}

/** The batches with their artworks, in the order of the rows. */
async function withArtworks(
  database: Database,
  rows: readonly ArtworkBatchesRow[],
): Promise<BatchRow[]> {
  if (rows.length === 0) return []
  let ids = rows.map((row) => row.id)
  let artworkRows = await database.findMany(artworks, {
    orderBy: ['position', 'asc'],
    where: inList(artworks.batch_id, ids),
  })
  let byBatch = new Map<string | null, ArtworkRow[]>()
  for (let row of artworkRows) {
    byBatch.set(row.batch_id, [...(byBatch.get(row.batch_id) ?? []), toArtwork(row)])
  }
  return rows.map((row) => toBatch(row, byBatch.get(row.id) ?? []))
}

async function batchOf(
  database: Database,
  row: ArtworkBatchesRow | null,
): Promise<BatchRow | null> {
  if (row === null) return null
  let [batch] = await withArtworks(database, [row])
  return batch ?? null
}

async function batchByFormKey(database: Database, formKey: string): Promise<BatchRow | null> {
  return batchOf(database, await database.findOne(artworkBatches, { where: { form_key: formKey } }))
}

async function batchById(database: Database, id: string): Promise<BatchRow | null> {
  return batchOf(database, await database.find(artworkBatches, id))
}

/** The batches of a query with the `count` of their artworks and the state they are in. */
function countedStates(
  result: DataManipulationResult,
): { batch: BatchRow; count: number; state: ArtworkState }[] {
  let counts = (result.rows ?? []).map((row) => readRow('artwork_batches', row).integer('count'))
  return readTableRows(artworkBatches, result).map((row, index) => {
    let batch = toBatch(row, [])
    return { batch, count: counts[index] ?? 0, state: batchState(batch) }
  })
}

/**
 * A tag the article or the group has not used yet: the batch's start in Prague time, a second
 * later for every batch of the same holder that already holds it, so the reply check never pairs
 * two.
 */
async function freeTag(
  database: Database,
  holder: HolderRef,
  at: Temporal.Instant,
): Promise<string> {
  let candidate = at
  for (;;) {
    let tag = batchTag(candidate)
    let where = { ...holderColumns(holder), tag }
    if ((await database.count(artworkBatches, { where })) === 0) return tag
    candidate = candidate.add({ seconds: 1 })
  }
}

/** The batches of _Ke kontrole_, the panel's number and Portál's card alike. */
async function reviewSummaryOf(database: Database): Promise<WaitingSummary> {
  let result = await database.exec(queueCandidates(null))
  return summarize(
    readTableRows(artworkBatches, result)
      .map((row) => toBatch(row, []))
      .filter(isQueued)
      .map((batch) => batch.replyReceivedAt ?? batch.archiveFailedAt),
  )
}

export function createArtworkStore(database: Database): ArtworkStore {
  return {
    async abandonedBatches() {
      /* In SQL, because the builder has no `rowid`, the order the attempts were written in. */
      let result = await database.exec(
        sql`SELECT * FROM artwork_batches WHERE created_at IS NULL ORDER BY rowid`,
      )
      return withArtworks(database, readTableRows(artworkBatches, result))
    },

    async addUpload(upload) {
      let row = await oneAtATime(database, () =>
        database.create(
          artworks,
          {
            ...holderColumns(upload),
            drive_file_id: upload.driveFileId,
            form_key: upload.formKey,
            id: newRowId(),
            is_readable: upload.isReadable,
            link_id: upload.linkId,
            mime_type: upload.mimeType,
            original_name: upload.originalName,
            size: upload.size,
            stored_name: upload.storedName,
            upload_key: upload.uploadKey,
            uploaded_at: stamp(upload.at),
          },
          { returnRow: true },
        ),
      )
      return toArtwork(row)
    },

    commitBatch(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          await transaction.updateMany(
            artworkBatches,
            { cleanup_at: null, created_at: stamp(at) },
            { where: { created_at: null, id } },
          )
          let batch = await batchById(transaction, id)
          if (batch === null) throw new Error('The batch was not written.')
          return batch
        }),
      )
    },

    async countsByArticle(issueId) {
      /* In SQL, because the builder has no count per group. */
      let result = await database.exec(
        sql`SELECT b.*, count(a.id) AS count
            FROM artwork_batches b JOIN artworks a ON a.batch_id = b.id
            WHERE b.issue_id = ${issueId} AND b.created_at IS NOT NULL AND b.discarded_at IS NULL
            GROUP BY b.id`,
      )
      let counts = new Map<string, ArtworkCounts>()
      for (let { batch, count, state } of countedStates(result)) {
        if (batch.articleId === null) continue
        let current = counts.get(batch.articleId) ?? NO_ARTWORKS
        counts.set(batch.articleId, { ...current, [state]: current[state] + count })
      }
      return counts
    },

    async countsByIssue() {
      /* In SQL, because the builder has no count per group. */
      let result = await database.exec(
        sql`SELECT b.*, count(a.id) AS count
            FROM artwork_batches b JOIN artworks a ON a.batch_id = b.id
            WHERE b.created_at IS NOT NULL AND b.discarded_at IS NULL
            GROUP BY b.id`,
      )
      let counts = new Map<string, ApprovedCount & { waiting: number }>()
      for (let { batch, count, state } of countedStates(result)) {
        let current = counts.get(batch.issueId) ?? { approved: 0, total: 0, waiting: 0 }
        counts.set(batch.issueId, {
          approved: current.approved + (state === 'approved' ? count : 0),
          total: current.total + count,
          waiting: current.waiting + (isWaiting(state) ? count : 0),
        })
      }
      return counts
    },

    discardAttempt(id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let batch = await transaction.find(artworkBatches, id)
          if (batch === null || batch.created_at !== null) return
          await transaction.updateMany(
            artworks,
            {
              author: null,
              batch_id: null,
              licence_doc_id: null,
              licence_file_id: null,
              licence_hash: null,
              position: null,
              source: null,
            },
            { where: { batch_id: id } },
          )
          await transaction.delete(artworkBatches, id)
        }),
      )
    },

    discardBatch(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let batch = await transaction.find(artworkBatches, id)
          if (batch === null || batch.created_at === null || batch.discarded_at !== null) {
            return 'gone'
          }
          if (batch.approved_at !== null) return 'approved'
          if (batch.consent_verified_at !== null) return 'verified'
          await transaction.update(artworkBatches, id, { discarded_at: stamp(at) })
          await transaction.updateMany(
            artworks,
            { removed_at: stamp(at) },
            { where: { batch_id: id, removed_at: null } },
          )
          return 'discarded'
        }),
      )
    },

    async discardedOf(holder) {
      let { article_id: articleId, group_id: groupId } = holderColumns(holder)
      let rows = await database.findMany(artworkBatches, {
        where: and(
          eq(artworkBatches.article_id, articleId),
          eq(artworkBatches.group_id, groupId),
          notNull(artworkBatches.created_at),
          notNull(artworkBatches.discarded_at),
        ),
      })
      return {
        count: rows.length,
        isReplyWaiting: rows.some((row) => isQueued(toBatch(row, []))),
      }
    },

    async expiredUploads(before) {
      /* In SQL, because the builder has no `rowid`, the order the uploads were written in. */
      let result = await database.exec(
        sql`SELECT * FROM artworks
            WHERE batch_id IS NULL AND removed_at IS NULL AND uploaded_at < ${stamp(before)}
            ORDER BY rowid`,
      )
      return readTableRows(artworks, result).map(toArtwork)
    },

    findBatch(id) {
      return batchById(database, id)
    },

    findBatchByFormKey(formKey) {
      return batchByFormKey(database, formKey)
    },

    async findUpload(id) {
      let row = await database.find(artworks, id)
      return row === null ? null : toArtwork(row)
    },

    async listByIssue(issueId) {
      /* In SQL, for the left joins and `rowid`. */
      let result = await database.exec(
        sql`SELECT b.*, coalesce(ar.name, g.name) AS holder_name,
              coalesce(ar.folder_id, g.folder_id) AS holder_folder_id,
              coalesce(ar.licences_folder_id, g.licences_folder_id) AS holder_licences_folder_id
            FROM artwork_batches b
            LEFT JOIN articles ar ON ar.id = b.article_id
            LEFT JOIN artwork_groups g ON g.id = b.group_id
            WHERE b.issue_id = ${issueId} AND b.created_at IS NOT NULL AND b.discarded_at IS NULL
            ORDER BY b.created_at DESC, b.rowid DESC`,
      )
      return listed(database, result)
    },

    async markForCleanup(id, at) {
      await oneAtATime(database, () =>
        database.updateMany(
          artworkBatches,
          { cleanup_at: stamp(at) },
          { where: { created_at: null, id } },
        ),
      )
    },

    async markMail(id, outcome, at) {
      let changes = {
        failed: { mail_failed_at: stamp(at) },
        refused: { mail_failed_at: stamp(at), mail_refused_at: stamp(at) },
        sent: { mail_sent_at: stamp(at) },
      }[outcome]
      await oneAtATime(database, () =>
        database.updateMany(artworkBatches, changes, { where: { id, mail_sent_at: null } }),
      )
    },

    async markRemoved(id, at) {
      await oneAtATime(database, () =>
        database.updateMany(
          artworks,
          { removed_at: stamp(at) },
          { where: { batch_id: null, id, removed_at: null } },
        ),
      )
    },

    async recordRequestName(id, name) {
      await oneAtATime(database, () =>
        database.updateMany(artworkBatches, { sent_holder_name: name }, { where: { id } }),
      )
    },

    async pendingCleanups() {
      /* In SQL, because the builder has no `rowid`, the order the attempts were written in. */
      let result = await database.exec(
        sql`SELECT * FROM artwork_batches
            WHERE created_at IS NULL AND cleanup_at IS NOT NULL ORDER BY rowid`,
      )
      return withArtworks(database, readTableRows(artworkBatches, result))
    },

    async recipientsSince(linkId, since) {
      let rows = await database.findMany(artworkBatches, {
        where: and(
          eq(artworkBatches.link_id, linkId),
          or(
            gte(artworkBatches.created_at, stamp(since)),
            and(isNull(artworkBatches.created_at), gte(artworkBatches.started_at, stamp(since))),
          ),
        ),
      })
      return [...new Set(rows.map((row) => row.provider_email.toLowerCase()))]
    },

    recentBatches(linkId, since) {
      return database.count(artworkBatches, {
        where: and(
          eq(artworkBatches.link_id, linkId),
          gte(artworkBatches.started_at, stamp(since)),
        ),
      })
    },

    async setLicenceDoc(artworkId, docId) {
      await oneAtATime(database, () =>
        database.updateMany(
          artworks,
          { licence_doc_id: docId },
          { where: { id: artworkId, licence_doc_id: null } },
        ),
      )
    },

    async setLicenceFile(artworkId, fileId, hash) {
      await oneAtATime(database, () =>
        database.updateMany(
          artworks,
          { licence_file_id: fileId, licence_hash: hash },
          { where: { id: artworkId, licence_file_id: null } },
        ),
      )
    },

    startBatch(batch) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let existing = await batchByFormKey(transaction, batch.formKey)
          if (existing !== null) return { batch: existing, isNew: false }
          /* A removal of the holder and this row are decided by the one write SQLite runs at a
             time: once the article or group is removed, no batch starts in its folder (`12z`,
             `12f`). */
          let holder =
            batch.articleId === null
              ? await transaction.find(artworkGroups, batch.groupId)
              : await transaction.find(articles, batch.articleId)
          if (holder !== null && holder.removed_at !== null) throw new HolderRemovedError()

          let id = newRowId()
          await transaction.create(artworkBatches, {
            ...holderColumns(batch),
            form_key: batch.formKey,
            id,
            issue_id: batch.issueId,
            link_id: batch.linkId,
            provider_email: batch.provider.email,
            provider_name: batch.provider.name,
            started_at: stamp(batch.at),
            tag: await freeTag(transaction, batch, batch.at),
          })
          for (let [index, artwork] of batch.artworks.entries()) {
            await transaction.updateMany(
              artworks,
              {
                author: artwork.author === '' ? null : artwork.author,
                batch_id: id,
                position: index + 1,
                source: artwork.source === '' ? null : artwork.source,
              },
              {
                where: {
                  batch_id: null,
                  form_key: batch.formKey,
                  id: artwork.id,
                  is_readable: true,
                  removed_at: null,
                },
              },
            )
          }
          let started = await batchById(transaction, id)
          if (started === null || started.artworks.length !== batch.artworks.length) {
            throw new Error('An artwork of the batch is no longer on its page.')
          }
          return { batch: started, isNew: true }
        }),
      )
    },

    async unsentByForm(formKey) {
      /* In SQL, because the builder has no `rowid`, the order the uploads were written in. */
      let result = await database.exec(
        sql`SELECT * FROM artworks
            WHERE form_key = ${formKey} AND batch_id IS NULL AND removed_at IS NULL ORDER BY rowid`,
      )
      return readTableRows(artworks, result).map(toArtwork)
    },

    uploadsSince(linkId, since) {
      return database.count(artworks, {
        where: and(eq(artworks.link_id, linkId), gte(artworks.uploaded_at, stamp(since))),
      })
    },

    claimForReplyCheck(runKey, at) {
      let lease = stamp(at.subtract({ minutes: CLAIM_MINUTES }))
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          /* Both in SQL, for the left joins and the order by an expression and `rowid`. */
          let open = await transaction.exec(
            sql`SELECT b.id FROM artwork_batches b JOIN issues i ON i.id = b.issue_id
              LEFT JOIN articles ar ON ar.id = b.article_id
              LEFT JOIN artwork_groups g ON g.id = b.group_id
              WHERE b.created_at IS NOT NULL AND b.approved_at IS NULL AND i.closed_at IS NULL
                AND (ar.id IS NULL OR ar.removed_at IS NULL)
                AND (g.id IS NULL OR g.removed_at IS NULL)
                AND (b.claimed_at IS NULL OR b.claimed_at < ${lease})
              ORDER BY coalesce(b.checked_at, ''), b.rowid
              LIMIT ${CLAIM_LIMIT}`,
          )
          let ids = (open.rows ?? []).map((row) => readRow('artwork_batches', row).text('id'))
          if (ids.length === 0) return []
          await transaction.updateMany(
            artworkBatches,
            { claim_key: runKey, claimed_at: stamp(at) },
            { where: inList(artworkBatches.id, ids) },
          )
          let claimed = await transaction.exec(
            sql`SELECT b.*, coalesce(ar.name, g.name) AS holder_name, NULL AS holder_folder_id,
                NULL AS holder_licences_folder_id, i.name AS issue_name,
                coalesce(b.sent_holder_name, ar.name, g.name) AS request_name,
                CASE
                  WHEN b.group_id IS NULL AND ar.licences_folder_missing_at IS NULL
                    THEN ar.licences_folder_id
                  WHEN b.group_id IS NOT NULL AND g.licences_folder_missing_at IS NULL
                    THEN g.licences_folder_id
                END AS licences_folder_id
              FROM artwork_batches b
              LEFT JOIN articles ar ON ar.id = b.article_id
              LEFT JOIN artwork_groups g ON g.id = b.group_id
              JOIN issues i ON i.id = b.issue_id
              WHERE b.id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
              ORDER BY coalesce(b.checked_at, ''), b.rowid`,
          )
          let joined = (claimed.rows ?? []).map((row) => {
            let reader = readRow('artwork_batches', row)
            return {
              issueName: reader.text('issue_name'),
              licencesFolderId: reader.optionalText('licences_folder_id'),
              requestName: reader.text('request_name'),
            }
          })
          let batches = await listed(transaction, claimed)
          return batches.flatMap((batch, index) => {
            let names = joined[index]
            return names === undefined ? [] : { ...batch, ...names }
          })
        }),
      )
    },

    recordReport(runKey, batchId, report, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let batch = await batchById(transaction, batchId)
          if (batch === null || batch.claimKey !== runKey) return 'unknown'
          let decision = decideReport(batch, report, at)
          await applyConsentPatch(transaction, 'batches', batchId, decision.patch)
          /* Reported, so the next run may take it; the key stays for a repeat of this report. */
          await transaction.update(artworkBatches, batchId, { claimed_at: null })
          return decision.answer
        }),
      )
    },

    async verifyConsent(id, replyMessageId, editor, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let batch = await batchById(transaction, id)
          if (batch === null || batch.createdAt === null || batchState(batch) !== 'review') {
            return false
          }
          /* The reply the editor read, not one that arrived after the page was drawn. */
          if (batch.replyMessageId !== replyMessageId) return false
          let issue = await transaction.find(issues, batch.issueId)
          if (issue === null || issue.closed_at !== null) return false
          await transaction.update(artworkBatches, id, {
            consent_verified_at: stamp(at),
            consent_verified_by_email: editor.email,
            consent_verified_by_name: editor.displayName,
          })
          return true
        }),
      )
    },

    async undoVerification(id) {
      /* Only in the window `13b` gives it: once the archive failed, the decision stands (`13c`). */
      let result = await oneAtATime(database, () =>
        database.updateMany(
          artworkBatches,
          {
            consent_verified_at: null,
            consent_verified_by_email: null,
            consent_verified_by_name: null,
          },
          {
            where: and(
              eq(artworkBatches.id, id),
              isNull(artworkBatches.approved_at),
              isNull(artworkBatches.archive_failed_at),
              notNull(artworkBatches.consent_verified_at),
            ),
          },
        ),
      )
      return result.affectedRows === 1
    },

    async reviewQueue(including) {
      let result = await database.exec(queueCandidates(including ?? null))
      let issueNames = (result.rows ?? []).map((row) =>
        readRow('artwork_batches', row).text('issue_name'),
      )
      let batches = await listed(database, result)
      return batches
        .map((batch, index) => ({ ...batch, issueName: issueNames[index] ?? '' }))
        .filter((batch) => batch.id === including || isQueued(batch))
    },

    async reviewCount() {
      return (await reviewSummaryOf(database)).count
    },

    reviewSummary() {
      return reviewSummaryOf(database)
    },
  }
}
