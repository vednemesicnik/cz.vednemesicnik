import type { AnyTable, Database, DataManipulationResult, TableRow } from 'remix/data-table'
import { and, eq, getTableName, gte, inList, isNull, ne, notNull, or, sql } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import {
  readRow,
  readTableRows,
  type RowReader,
} from '@vednemesicnik/server-kit/row-reader.server.ts'

import {
  CLAIM_LIMIT,
  CLAIM_MINUTES,
  clauseKey,
  correctedClauseKey,
  type ClauseDetail,
  type ClauseOutcome,
  clauseState,
  type ClauseStatus,
  countClauses,
  sendKey,
  REPLY_CLAIM_LIMIT,
} from '../domain/approvals.ts'
import type { ArticleStep, Author, FinalVersion, ReplacedVersion } from '../domain/article.ts'
import type { ArticleFolderKind } from '../domain/article-folders.ts'
import { isAgreed } from '../domain/article-fixes.ts'
import { isReplaceable } from '../domain/final-version-replacement.ts'
import type { RecordClause } from '../domain/record.ts'
import type { ApprovedCount } from '../domain/issue.ts'
import type { DigestCandidate } from '../domain/proofreading-digest.ts'
import { type BatchReport, decideReport } from '../domain/reply-check.ts'
import { optionalInstant, stamp } from '../domain/time.ts'
import { summarize, type WaitingSummary } from '../domain/waiting-summary.ts'
import { answeredAtOf, applyConsentPatch } from './consent-patch.server.ts'
import { insertLink } from './links.server.ts'
import {
  articleAuthors,
  type ArticleAuthorsRow,
  articleClauses,
  type ArticleClausesRow,
  articles,
  type ArticlesRow,
  artworkBatches,
  artworks,
  finalVersions,
  type FinalVersionsRow,
  issues,
  links,
} from './schema.generated.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * Articles in the app's database, the source of truth for them, and the attempts
 * that create them.
 *
 * An attempt is written before Drive is asked for anything and keeps each file's ID the moment
 * Drive returns it, so a failed one knows what to put in the bin (`11c`). Only a committed row is
 * an article; nothing else reads an attempt.
 */

export type ArticleAuthor = Author & {
  position: number
  welcomeFailedAt: Temporal.Instant | null
  welcomeSentAt: Temporal.Instant | null
}

export type DriveFileKind = 'artworks-folder' | 'doc' | 'folder' | 'licences-folder' | 'meta'

/** When the app found each of the article's three folders missing, `null` while it is not. */
export type MissingFolders = Readonly<Record<ArticleFolderKind, Temporal.Instant | null>>

export type ArticleRow = {
  artworksFolderId: string | null
  authors: ArticleAuthor[]
  cleanupAt: Temporal.Instant | null
  createdAt: Temporal.Instant | null
  docId: string | null
  folderId: string | null
  /** The final version that stands, `null` while there is none or it was cancelled (`15f`). */
  finalVersion: FinalVersion | null
  formKey: string
  /** The handover that stands, `null` while there is none or it was cancelled (`01a`). */
  handover: ArticleStep | null
  /**
   * The cancelled handover, kept so that _Vrátit_ restores it whole (`12l`): when it was made, and
   * when it was cancelled, which is what the restore must find unchanged.
   */
  cancelledHandover: { at: Temporal.Instant; cancelledAt: Temporal.Instant } | null
  id: string
  issueId: string
  licencesFolderId: string | null
  linkId: string
  metaFileId: string | null
  missing: MissingFolders
  name: string
  /** The take that stands, `null` while there is none or it was cancelled (`01a`). */
  proofreading: Proofreading | null
  /**
   * The cancelled take, kept so that _Vrátit_ gives it back whole (`15d`): who had it and since
   * when, and when it was cancelled, which is what the restore must find unchanged.
   */
  cancelledProofreading: (Proofreading & { cancelledAt: Temporal.Instant }) | null
  /** When an editor-in-chief removed it (`12z`); a removed article is in no list or count. */
  removedAt: Temporal.Instant | null
  startedAt: Temporal.Instant
}

/** Who took the article on the page Korektura, and when (`01a`, `15d`). */
export type Proofreading = ArticleStep

/**
 * What a take, a cancellation or a restore came to. Only `done` wrote anything, and `at` is the
 * take's time (the cancellation's, for a cancel). Otherwise the article now stands as the outcome
 * says: taken by somebody (with who and since when), not taken, in a closed issue, or gone.
 * `isHandedOver` says where an article without a take stands: _Dopsáno_ or _Píše se_.
 */
export type ProofreadingOutcome =
  | { at: Temporal.Instant; isHandedOver: boolean; kind: 'done' }
  | { kind: 'proofreading'; step: ArticleStep }
  | { isHandedOver: boolean; kind: 'not-proofreading' }
  | { issueName: string; kind: 'closed' }
  | { kind: 'final-version'; step: ArticleStep }
  | { kind: 'gone' }

/**
 * What marking the final version came to (`15f`). Only `done` wrote anything. Otherwise the
 * article now stands as the outcome says: marked already (by whom and when), taken by somebody
 * else or under another take than the card showed, no longer taken, in a closed issue, or gone.
 */
export type FinalVersionOutcome =
  | { at: Temporal.Instant; kind: 'done' }
  | { kind: 'final-version'; step: ArticleStep }
  | { kind: 'proofreading'; step: ArticleStep }
  | { isHandedOver: boolean; kind: 'not-proofreading' }
  | { issueName: string; kind: 'closed' }
  | { kind: 'gone' }

/**
 * What cancelling the final version came to (`15g`). `done` gives the PDF's ID, for the bin, and
 * the time of the marking that stands again when the cancelled one had replaced it (`12s`).
 * `too-late` is a marking whose clause a run of the job has taken; `not-final` one that is no
 * longer the marking the card showed, or never was.
 */
export type CancelFinalOutcome =
  | { kind: 'done'; pdfFileId: string; restored: Temporal.Instant | null }
  | { kind: 'not-final' }
  | { kind: 'too-late' }
  | { issueName: string; kind: 'closed' }
  | { kind: 'gone' }

/**
 * What marking a new version in place of the standing one came to (`12r`, `12s`). Only `done`
 * wrote anything. Otherwise the article now stands as the outcome says: another marking than the
 * row showed stands (`replaced`, with it), none stands (`not-final`), every author agreed
 * meanwhile, the issue was closed, or the article is gone or its marking may still be cancelled.
 */
export type ReplaceFinalOutcome =
  | { at: Temporal.Instant; kind: 'done' }
  | { kind: 'replaced'; step: ArticleStep }
  | { kind: 'not-final' }
  | { kind: 'all-approved' }
  | { issueName: string; kind: 'closed' }
  | { kind: 'gone' }

/** A clause a run of `Article_Approvals` took to send: what its e-mail needs (cz.vednemesicnik.publikace#89). */
export type ClaimedClause = {
  articleName: string
  authorEmail: string
  authorName: string
  clauseKey: string
  docId: string
  issueName: string
  pdfFileId: string
  /** The PDF's sha256, which names the attachment as the old job names it. */
  pdfHash: string
  /**
   * The clause replaces the same author's clause of an earlier marking that a run once took, so an
   * e-mail may have reached the author, and this one says it replaces it (`20f`, cz.vednemesicnik.publikace#90).
   */
  replacesEarlier: boolean
  /**
   * The author had given consent to the earlier marking (_Souhlas udělen_, _Souhlas zaznamenán_
   * or a consent whose archive failed), so the e-mail opens with the 20f lines for an author who
   * agreed (cz.vednemesicnik.publikace#101, `znor6hp8`). Implies `replacesEarlier`.
   */
  replacesAgreed: boolean
  /** The Mailer's key for this sending, a new one after _Poslat žádost znovu_ (`sendKey`). */
  sendKey: string
  signature: string
}

/**
 * What _Poslat žádost znovu_ came to (`12b`). `done` gives how many clauses went back to
 * _K odeslání_; `nothing` is a row whose clauses all changed meanwhile, or a marking that is no
 * longer the one it showed.
 */
export type ResendClausesOutcome =
  | { count: number; kind: 'done' }
  | { kind: 'nothing' }
  | { issueName: string; kind: 'closed' }
  | { kind: 'gone' }

/**
 * What _Přejmenovat článek_ came to (`12x`). Every refusal wrote nothing: a final version marked
 * meanwhile, with who and when, a rename by somebody else, an issue closed meanwhile.
 */
export type RenameArticleOutcome =
  | { kind: 'renamed' }
  | { kind: 'renamed-meanwhile' }
  | { kind: 'final-version'; step: ArticleStep }
  | { issueName: string; kind: 'closed' }
  | { kind: 'gone' }

/**
 * What _Upravit autory_ came to (`12y`). `saved` gives the places, in the new order, whose address
 * is new to the article and gets the welcome; `corrected` how many clauses went back to be sent.
 * Every refusal wrote nothing: a final version marked or replaced meanwhile (`final-version`), the
 * one the dialog showed cancelled (`cancelled`), an author who agreed meanwhile (`agreed`).
 */
export type EditAuthorsOutcome =
  | { kind: 'saved'; welcome: number[] }
  | { count: number; kind: 'corrected' }
  | { kind: 'final-version' }
  | { kind: 'cancelled' }
  | { agreedAt: Temporal.Instant | null; kind: 'agreed'; name: string }
  | { issueName: string; kind: 'closed' }
  | { kind: 'gone' }

/** One author corrected after the final version: the clause the dialog showed, and its new data. */
export type ClauseCorrection = { clauseId: string; email: string; name: string }

/** A clause a run took to ask about its reply, and where its archive goes (cz.vednemesicnik.publikace#89). */
export type ClaimedReply = {
  articleName: string
  authorEmail: string
  authorName: string
  clauseKey: string
  /** A person decided the reply is a consent (_Je to souhlas_), so any reply is archived. */
  isVerified: boolean
  issueName: string
  /** `null` when the article's `Licence` was found missing: the job then reports a failed archive. */
  licencesFolderId: string | null
}

/** One author's clause as _Ke kontrole_ shows it (`13a`–`13c`). */
export type QueuedClause = ClauseStatus & {
  archiveError: string | null
  articleId: string
  articleName: string
  authorEmail: string
  authorName: string
  consentVerifiedByName: string | null
  id: string
  issueName: string
  replyReceivedAt: Temporal.Instant | null
  replyText: string | null
}

export type ReplyAnswer = 'accepted' | 'superseded' | 'unknown'

/**
 * The PDF a marking stored, and the tag it carries on Drive. `docModifiedAt` is the Doc's
 * `modifiedTime` read just before the export, the baseline a later revision is measured from
 * (cz.vednemesicnik.publikace#101); `null` when Drive gave none, and the marking's own time stands in.
 */
export type FinalVersionPdf = {
  attemptKey: string
  docModifiedAt: Temporal.Instant | null
  fileId: string
  hash: string
}

/**
 * A standing marking of an open issue every author agreed to, whose Doc the issue detail asks
 * Drive about (cz.vednemesicnik.publikace#101): its Doc, the baseline a revision counts from, the `modifiedTime` the last
 * check examined, and the revision found so far, so a check can tell a new find from one it knew.
 */
export type DocCheckTarget = {
  articleId: string
  baseline: Temporal.Instant
  checkedAt: Temporal.Instant
  docId: string
  markedAt: Temporal.Instant
  revisedAt: Temporal.Instant | null
}

/** An article on the page Korektura (`15a`): only what a proofreader needs for the work. */
export type QueueArticle = {
  authors: readonly string[]
  /** The cancelled take, which keeps a card just cancelled where its take put it (`15d`). */
  cancelledProofreading: Proofreading | null
  createdAt: Temporal.Instant
  docId: string
  finalVersion: FinalVersion | null
  handover: ArticleStep | null
  id: string
  issueName: string
  name: string
  proofreading: Proofreading | null
}

/**
 * What a handover, a cancellation or a restore came to. Anything but `done` wrote nothing: the
 * article was meanwhile handed over (with that handover), taken by a proofreader (with who and
 * since when), or has no handover to cancel or restore.
 */
export type HandoverOutcome =
  | { at: Temporal.Instant; kind: 'done' }
  | { kind: 'handed-over'; step: ArticleStep }
  | { kind: 'not-handed-over' }
  | { kind: 'proofreading'; step: ArticleStep }
  | { kind: 'gone' }

/**
 * What _Odebrat článek_ came to (`12z`). Only `removed` wrote anything. Otherwise the article now
 * stands as the outcome says: taken by a proofreader (with who and since when), holding a batch
 * that is not discarded, in a closed issue, past _Dopsáno_, or removed or never created.
 */
export type RemoveArticleOutcome =
  | { kind: 'removed' }
  | { kind: 'already-removed' }
  | { kind: 'proofreading'; step: ArticleStep }
  | { kind: 'has-artworks' }
  | { issueName: string; kind: 'closed' }
  | { kind: 'too-late' }

/** What a confirmed digest told, each with the time it carried, so a change since survives. */
export type { DigestCandidate }

export type AnnouncedDigest = {
  cancelled: readonly { handedOverAt: Temporal.Instant; id: string }[]
  handedOver: readonly { handedOverAt: Temporal.Instant; id: string }[]
}

/** A committed article: its files exist. */
export type Article = ArticleRow & { createdAt: Temporal.Instant; docId: string; folderId: string }

export type NewAttempt = {
  at: Temporal.Instant
  authors: readonly Author[]
  formKey: string
  issueId: string
  linkId: string
  name: string
}

export type ArticleStore = {
  /** Every attempt left uncommitted, for the cleanup at startup, when no request is running. */
  abandonedAttempts(): Promise<ArticleRow[]>
  /** Commits the attempt as an article and gives it its link for artworks, in one transaction. */
  commit(id: string, at: Temporal.Instant): Promise<Article>
  /**
   * Created articles per issue, and how many of them are _Schváleno_ (`01a`), for the overview's
   * counts and the line under them (`11a`). An issue without an article is absent.
   */
  countsByIssue(): Promise<Map<string, ApprovedCount>>
  /** Removes an attempt whose files are in the bin; its authors go with it. */
  discard(id: string): Promise<void>
  findByFormKey(formKey: string): Promise<ArticleRow | null>
  findById(id: string): Promise<ArticleRow | null>
  /**
   * A created article for a link from the morning digest (`15e`): its name and its issue, open or
   * closed, so that the page can say why the article is not on it. Only one that was handed over,
   * as only those were ever in a digest: an ID tried by hand learns nothing of the closed issues.
   */
  findForQueue(id: string): Promise<{
    hasFinalVersion: boolean
    isIssueClosed: boolean
    issueName: string
    name: string
  } | null>
  /**
   * Hands the article over to proofreading (`12k`), unless it was handed over meanwhile or a
   * proofreader took it. A cancelled handover is replaced by this one.
   */
  handOver(
    id: string,
    by: { email: string; name: string | null },
    at: Temporal.Instant,
  ): Promise<HandoverOutcome>
  /**
   * Cancels the standing handover (`12k`). With `handedOverAt`, only that very handover: _Vrátit_
   * after a handover must not cancel one somebody made since.
   */
  cancelHandover(
    id: string,
    at: Temporal.Instant,
    handedOverAt?: Temporal.Instant,
  ): Promise<HandoverOutcome>
  /**
   * _Vrátit_ after a cancellation (`12l`): the cancelled handover stands again, with its own time
   * and its own place in the digest, if it is still the one cancelled at `cancelledAt`.
   */
  restoreHandover(id: string, cancelledAt: Temporal.Instant): Promise<HandoverOutcome>
  /** Every article the morning digest may speak of, the oldest handover first (`12n`). */
  listForDigest(): Promise<DigestCandidate[]>
  /** Every created article of every open issue, for the page Korektura (`15a`). */
  listForQueue(): Promise<QueueArticle[]>
  /** The articles in _Dopsáno_ of open issues: the number beside _Korektura_ in the panel. */
  queueCount(): Promise<number>
  /** `queueCount()` and since when the earliest of those articles was handed over, for Portál. */
  queueSummary(): Promise<WaitingSummary>
  /**
   * _Odebrat článek_ (`12z`): marks the article removed while it is in _Píše se_ or _Dopsáno_ of an
   * open issue and has no batch that is not discarded, an upload still being sent counted. Its
   * unsent uploads take the same time, so the sweep of unsent uploads leaves them to the folder's
   * bin. Drive is binned after, so a refusal there is the caller's to undo with `unmarkRemoved`.
   */
  markRemoved(id: string, at: Temporal.Instant): Promise<RemoveArticleOutcome>
  /** Takes back a removal that Drive did not finish, its unsent uploads with it. */
  unmarkRemoved(id: string, at: Temporal.Instant): Promise<void>
  /** Records what a digest the Mailer confirmed told, where nothing changed since. */
  markAnnounced(digest: AnnouncedDigest, at: Temporal.Instant): Promise<void>
  /** The issue's created articles, newest first. */
  listCreated(issueId: string): Promise<Article[]>
  /** The folders the app reached again: their records go. */
  clearMissing(id: string, kinds: readonly ArticleFolderKind[]): Promise<void>
  /** An attempt whose cleanup did not get through, to be tried again. */
  markForCleanup(id: string, at: Temporal.Instant): Promise<void>
  /** The folders the app found missing; one already recorded keeps the time it was found. */
  markMissing(id: string, kinds: readonly ArticleFolderKind[], at: Temporal.Instant): Promise<void>
  /**
   * _Vzít si korekturu_ (`15d`), while nobody has the article and its issue is open. A cancelled
   * take is replaced. `shown` is the state the card showed: taken from _Dopsáno_, it writes only
   * while the handover stands, because the proofreader chose a handed-over text. Taken from
   * _Píše se_, a handover made meanwhile does not stop it: they wanted the text either way.
   */
  takeProofreading(
    id: string,
    by: { email: string; name: string | null },
    at: Temporal.Instant,
    shown: 'handedOver' | 'writing',
  ): Promise<ProofreadingOutcome>
  /**
   * _Zrušit korekturu_ (`15d`). With `proofreadAt`, only that very take: _Vrátit_ after a take
   * must not cancel one somebody made since. With `owner`, only a take of that account: a
   * proofreader cancels their own, an editor-in-chief passes none.
   */
  cancelProofreading(
    id: string,
    at: Temporal.Instant,
    options?: { owner?: string; proofreadAt?: Temporal.Instant },
  ): Promise<ProofreadingOutcome>
  /**
   * _Vrátit_ after a cancellation (`15d`): the cancelled take stands again, with whoever had it
   * and its own time, if it is still the one cancelled at `cancelledAt` and nobody took the
   * article since. With `owner`, only a take of that account.
   */
  restoreProofreading(
    id: string,
    cancelledAt: Temporal.Instant,
    options?: { owner?: string },
  ): Promise<ProofreadingOutcome>
  /**
   * Whether _Označit finální verzi_ may go ahead (`15f`), read before Drive is asked to store
   * anything: `null` when it may, else what stands in the way. `takenAt` is the take the card
   * showed; `owner` limits it to that account's take, and an editor-in-chief passes none.
   */
  checkFinalVersion(
    id: string,
    takenAt: Temporal.Instant,
    owner?: string,
  ): Promise<Exclude<FinalVersionOutcome, { kind: 'done' }> | null>
  /**
   * Records the final version and one clause _K odeslání_ per author, in one transaction, with
   * the same checks as `checkFinalVersion` made again: anything else wrote nothing, and the PDF
   * is the caller's to put in the bin.
   */
  markFinalVersion(input: {
    at: Temporal.Instant
    by: { email: string; name: string | null }
    id: string
    owner?: string
    pdf: FinalVersionPdf
    takenAt: Temporal.Instant
  }): Promise<FinalVersionOutcome>
  /**
   * _Zrušit finální verzi_ of the marking made at `markedAt`, while no run has taken a clause:
   * its clauses go, the article is _Korektura_ of the same take again.
   */
  cancelFinalVersion(
    id: string,
    at: Temporal.Instant,
    markedAt: Temporal.Instant,
    owner?: string,
  ): Promise<CancelFinalOutcome>
  /**
   * Whether a new version may be marked in place of the one marked at `markedAt` (`12r`), read
   * before Drive is asked to store anything: `null` when it may, else what stands in the way.
   */
  checkReplaceFinalVersion(
    id: string,
    markedAt: Temporal.Instant,
  ): Promise<Exclude<ReplaceFinalOutcome, { kind: 'done' }> | null>
  /**
   * Records the new version and one clause _K odeslání_ per author in place of the marking made at
   * `markedAt`, which stops standing, in one transaction and with the same checks made again.
   * Anything else wrote nothing, and the PDF is the caller's to put in the bin.
   */
  replaceFinalVersion(input: {
    at: Temporal.Instant
    by: { email: string; name: string | null }
    id: string
    markedAt: Temporal.Instant
    pdf: FinalVersionPdf
  }): Promise<ReplaceFinalOutcome>
  /** The article's replaced markings, the newest first, each with its clauses (`12s`). */
  replacedVersions(id: string): Promise<ReplacedVersion[]>
  /**
   * The marking that stands in place of the one this clause belongs to, once that one was
   * replaced, for the toast of `13a`; `null` while the clause's own marking stands.
   */
  replacingVersionOf(clauseId: string): Promise<ArticleStep | null>
  /**
   * Every clause of the issue's markings that were not cancelled, replaced ones included, for
   * Redakční doložky in the Evidence (cz.vednemesicnik.publikace#111). A cancelled marking never left the app.
   */
  listClausesForRecord(issueId: string): Promise<RecordClause[]>
  /** The markings of the issue the detail asks Drive about, while the issue is open (cz.vednemesicnik.publikace#101). */
  listDocCheckTargets(issueId: string): Promise<DocCheckTarget[]>
  /**
   * What a check of the Doc found: the `modifiedTime` it examined and, when it found one, the
   * newest revision after the baseline. Only ever moves forward, and only for the marking made at
   * `markedAt` while it stands; a revision once recorded is never cleared.
   */
  recordDocCheck(
    articleId: string,
    markedAt: Temporal.Instant,
    found: { checkedAt: Temporal.Instant; revisedAt: Temporal.Instant | null },
  ): Promise<void>
  /**
   * The clauses _K odeslání_ of standing markings in open issues, for one run of the job: each
   * taken under `runKey` and not handed to another run for `CLAIM_MINUTES`. Taking one ends the
   * marking's way back for good.
   */
  claimForSending(runKey: string, at: Temporal.Instant): Promise<ClaimedClause[]>
  /**
   * _Poslat žádost znovu_ on the marking made at `markedAt` (`12b`): every clause of it the Mailer
   * did not confirm, or sent with no reply since, goes back to _K odeslání_ for the next run, under
   * a new attempt. `first_claimed_at` stays, so the marking stays past its way back.
   */
  resendClauses(id: string, markedAt: Temporal.Instant): Promise<ResendClausesOutcome>
  /** What the run did with a clause it claimed; `unknown` for one it did not claim. */
  recordSending(
    runKey: string,
    key: string,
    outcome: ClauseOutcome,
    at: Temporal.Instant,
  ): Promise<'done' | 'unknown'>
  /**
   * The clauses whose reply a run asks about, under the run's key: sent, or not confirmed by the
   * Mailer (a copy may have arrived after all), not yet approved, of a standing marking in an
   * open issue, and not claimed by another run in the last `CLAIM_MINUTES`. The least recently
   * checked first.
   */
  claimForReplies(runKey: string, at: Temporal.Instant): Promise<ClaimedReply[]>
  /** What one report of a reply does to a clause the run claimed; `unknown` for one it did not. */
  recordReply(
    runKey: string,
    key: string,
    report: BatchReport,
    at: Temporal.Instant,
  ): Promise<ReplyAnswer>
  /**
   * _Je to souhlas_ on the reply the card showed, `replyMessageId`; `false` when the clause is not
   * in _Ke kontrole_ any more, its issue was closed, or a newer reply arrived meanwhile.
   */
  verifyClause(
    id: string,
    replyMessageId: string,
    editor: { displayName: string; email: string },
    at: Temporal.Instant,
  ): Promise<boolean>
  /** _Vrátit_ until the job archives (`13b`); `false` once it has or failed to, or with nothing to take back. */
  undoClauseVerification(id: string): Promise<boolean>
  /**
   * The clauses of _Ke kontrole_, the oldest reply first, and the clause `including` names where
   * it stands, decided, approved or in a closed issue: the card just decided or answered keeps its
   * place until the next load (`13b`, `13e`).
   */
  reviewQueue(including?: string): Promise<QueuedClause[]>
  /** How many cards of articles _Ke kontrole_ has, for the panel. */
  reviewCount(): Promise<number>
  /**
   * `reviewCount()` and since when the oldest of those cards waits: its reply, or the failed
   * archive of a clause that has none, for Portál.
   */
  reviewSummary(): Promise<WaitingSummary>
  markWelcome(
    articleId: string,
    position: number,
    outcome: 'failed' | 'sent',
    at: Temporal.Instant,
  ): Promise<void>
  /**
   * What the issue's articles add to _Čeká na vás_ (`11a`): one for each article whose tag waits
   * on the editors-in-chief (_Chyba_, _Ke kontrole_, _Upraveno po schválení_, `01d`) and one for
   * each article with a missing folder, however many of its three (`12j`). An issue with nothing
   * waiting is absent.
   */
  waitingCountsByIssue(): Promise<Map<string, number>>
  /** Attempts whose cleanup failed, safe to take while other requests run. */
  pendingCleanups(): Promise<ArticleRow[]>
  /**
   * Attempts through a link since a moment, under way or committed: what the limit counts. A
   * failed one is discarded and no longer counts, as it sent nothing.
   */
  recentAttempts(linkId: string, since: Temporal.Instant): Promise<number>
  /**
   * Renames the article while it has no final version and still has the name the dialog showed
   * (`12x`). Drive is renamed before, so a refusal is the caller's to undo there.
   */
  rename(input: {
    id: string
    /** A `_meta.json` written anew because the one on record was gone for good. */
    metaFileId?: string
    name: string
    shownName: string
  }): Promise<RenameArticleOutcome>
  /**
   * Puts the authors in place of the article's, before the final version (`12y`). An address the
   * article already had keeps its welcome as it stood, matched by the address and not by the
   * place; the answer names the places whose address is new.
   */
  replaceAuthors(input: {
    authors: readonly Author[]
    id: string
    metaFileId?: string
  }): Promise<EditAuthorsOutcome>
  /**
   * Corrects authors who have not agreed, after the final version marked at `markedAt` (`12y`):
   * the author and the clause together. A clause that changed gets a new key and goes back to
   * _K odeslání_ with any reply to the earlier request dropped, since that reply answered other
   * details. A correction that changes nothing leaves its clause as it is.
   */
  correctAuthors(input: {
    at: Temporal.Instant
    corrections: readonly ClauseCorrection[]
    id: string
    markedAt: Temporal.Instant
    metaFileId?: string
  }): Promise<EditAuthorsOutcome>
  /** Stores a file's ID once; one already stored is never replaced. */
  setDriveId(id: string, kind: DriveFileKind, fileId: string): Promise<void>
  /**
   * The attempt for this form key, created unless it exists; `isNew` says which. `issue-removed`
   * when the issue was removed after the link was read (`12w`): the removal and the row are
   * decided by the one write SQLite runs at a time.
   */
  startAttempt(
    attempt: NewAttempt,
  ): Promise<{ attempt: ArticleRow; isNew: boolean } | 'issue-removed'>
}

/** The column that keeps each file's ID. */
const FILE_COLUMNS = {
  'artworks-folder': 'artworks_folder_id',
  doc: 'doc_id',
  folder: 'folder_id',
  'licences-folder': 'licences_folder_id',
  meta: 'meta_file_id',
} as const satisfies Record<DriveFileKind, keyof ArticlesRow>

/** The column that says since when a folder is missing (`12j`). */
const MISSING_COLUMNS = {
  article: 'folder_missing_at',
  artworks: 'artworks_folder_missing_at',
  licences: 'licences_folder_missing_at',
} as const satisfies Record<ArticleFolderKind, keyof ArticlesRow>

/** The Doc's `modifiedTime` before the export as the schema stores it, `null` when unknown. */
function docStamp(pdf: FinalVersionPdf): string | null {
  return pdf.docModifiedAt === null ? null : stamp(pdf.docModifiedAt)
}

/** Each row of a join as its table's own, with a reader of the columns the join adds to it. */
function joinedRows<Table extends AnyTable>(
  table: Table,
  result: DataManipulationResult,
): { joined: RowReader; row: TableRow<Table> }[] {
  return (result.rows ?? []).flatMap((raw) =>
    readTableRows(table, { rows: [raw] }).map((row) => ({
      joined: readRow(getTableName(table), raw),
      row,
    })),
  )
}

function toAuthor(row: ArticleAuthorsRow): ArticleAuthor {
  return {
    email: row.email,
    name: row.name,
    position: row.position,
    welcomeFailedAt: optionalInstant(row.welcome_failed_at),
    welcomeSentAt: optionalInstant(row.welcome_sent_at),
  }
}

function toRow(
  row: ArticlesRow,
  authors: ArticleAuthor[],
  finalVersion: FinalVersion | null,
): ArticleRow {
  return {
    finalVersion,
    artworksFolderId: row.artworks_folder_id,
    authors,
    cleanupAt: optionalInstant(row.cleanup_at),
    createdAt: optionalInstant(row.created_at),
    docId: row.doc_id,
    folderId: row.folder_id,
    formKey: row.form_key,
    handover: toHandover(row, false),
    cancelledHandover: toCancelledHandover(row),
    id: row.id,
    issueId: row.issue_id,
    licencesFolderId: row.licences_folder_id,
    linkId: row.link_id,
    metaFileId: row.meta_file_id,
    missing: {
      article: optionalInstant(row.folder_missing_at),
      artworks: optionalInstant(row.artworks_folder_missing_at),
      licences: optionalInstant(row.licences_folder_missing_at),
    },
    name: row.name,
    proofreading: toProofreading(row, false),
    cancelledProofreading: toCancelledProofreading(row),
    removedAt: optionalInstant(row.removed_at),
    startedAt: Temporal.Instant.from(row.started_at),
  }
}

function toProofreading(row: ArticlesRow, isCancelled: boolean): Proofreading | null {
  let at = optionalInstant(row.proofread_at)
  let email = row.proofread_by_email
  if (at === null || email === null) return null
  if ((row.proofreading_cancelled_at !== null) !== isCancelled) return null
  return { at, email, name: row.proofread_by_name }
}

function toCancelledProofreading(row: ArticlesRow): ArticleRow['cancelledProofreading'] {
  let take = toProofreading(row, true)
  let cancelledAt = optionalInstant(row.proofreading_cancelled_at)
  return take === null || cancelledAt === null ? null : { ...take, cancelledAt }
}

function toHandover(row: ArticlesRow, isCancelled: boolean): ArticleStep | null {
  let at = optionalInstant(row.handed_over_at)
  let email = row.handed_over_by_email
  if (at === null || email === null) return null
  if ((row.handover_cancelled_at !== null) !== isCancelled) return null
  return { at, email, name: row.handed_over_by_name }
}

function toCancelledHandover(row: ArticlesRow): ArticleRow['cancelledHandover'] {
  let handover = toHandover(row, true)
  let cancelledAt = optionalInstant(row.handover_cancelled_at)
  return handover === null || cancelledAt === null ? null : { at: handover.at, cancelledAt }
}

/** Why a step on the handover wrote nothing, read from the article as it now is. */
function refusalOf(row: ArticleRow | null): HandoverOutcome {
  if (row === null || row.createdAt === null || row.removedAt !== null) return { kind: 'gone' }
  if (row.proofreading !== null) return { kind: 'proofreading', step: row.proofreading }
  if (row.handover !== null) return { kind: 'handed-over', step: row.handover }
  return { kind: 'not-handed-over' }
}

/** An article with its issue's name, and whether that issue is closed. */
type ArticleInIssue = { isClosed: boolean; issueName: string; row: ArticleRow }

/** The article and its issue, open or closed; `null` for one removed or not created. */
async function withIssue(database: Database, id: string): Promise<ArticleInIssue | null> {
  let row = await byId(database, id)
  if (row === null || row.createdAt === null || row.removedAt !== null) return null
  let issue = await database.find(issues, row.issueId)
  if (issue === null) return null
  return { isClosed: issue.closed_at !== null, issueName: issue.name, row }
}

/** Where a step on the take left the article, read from it as it now is, its issue included. */
async function proofreadingRefusalOf(database: Database, id: string): Promise<ProofreadingOutcome> {
  let found = await withIssue(database, id)
  if (found === null) return { kind: 'gone' }
  let { isClosed, issueName, row } = found
  if (isClosed) return { issueName, kind: 'closed' }
  if (row.finalVersion !== null) return { kind: 'final-version', step: row.finalVersion }
  if (row.proofreading !== null) return { kind: 'proofreading', step: row.proofreading }
  return { isHandedOver: row.handover !== null, kind: 'not-proofreading' }
}

/** What stands in the way of marking the take shown at `takenAt`, or `null`. */
async function finalVersionRefusalOf(
  database: Database,
  id: string,
  takenAt: Temporal.Instant,
  owner: string | undefined,
): Promise<Exclude<FinalVersionOutcome, { kind: 'done' }> | null> {
  let found = await withIssue(database, id)
  if (found === null) return { kind: 'gone' }
  let { isClosed, issueName, row } = found
  if (isClosed) return { issueName, kind: 'closed' }
  if (row.finalVersion !== null) return { kind: 'final-version', step: row.finalVersion }
  if (row.proofreading === null) {
    return { isHandedOver: row.handover !== null, kind: 'not-proofreading' }
  }
  /* Another take than the card showed, or the take of somebody else: the step was decided over
     a card that is no longer true (`15g`). */
  let isOtherTake = !row.proofreading.at.equals(takenAt)
  let isOtherOwner = owner !== undefined && row.proofreading.email !== owner
  if (isOtherTake || isOtherOwner) return { kind: 'proofreading', step: row.proofreading }
  return null
}

/** What stands in the way of cancelling the marking made at `markedAt`, or `null`. */
async function cancelFinalRefusalOf(
  database: Database,
  id: string,
  markedAt: Temporal.Instant,
  owner: string | undefined,
): Promise<Exclude<CancelFinalOutcome, { kind: 'done' }> | null> {
  let found = await withIssue(database, id)
  if (found === null) return { kind: 'gone' }
  let { isClosed, issueName, row } = found
  if (isClosed) return { issueName, kind: 'closed' }
  let finalVersion = row.finalVersion
  if (finalVersion === null || !finalVersion.at.equals(markedAt)) return { kind: 'not-final' }
  if (owner !== undefined && row.proofreading?.email !== owner) return { kind: 'not-final' }
  /* A new version is the editors-in-chief's step: a proofreader never cancels one (`12s`). */
  if (owner !== undefined && finalVersion.isReplacement) return { kind: 'not-final' }
  if (!finalVersion.isCancellable) return { kind: 'too-late' }
  return null
}

/** What stands in the way of marking a new version in place of the one made at `markedAt`. */
async function replaceFinalRefusalOf(
  database: Database,
  id: string,
  markedAt: Temporal.Instant,
): Promise<Exclude<ReplaceFinalOutcome, { kind: 'done' }> | null> {
  let found = await withIssue(database, id)
  if (found === null) return { kind: 'gone' }
  let { isClosed, issueName, row } = found
  if (isClosed) return { issueName, kind: 'closed' }
  let finalVersion = row.finalVersion
  if (finalVersion === null) return { kind: 'not-final' }
  if (!finalVersion.at.equals(markedAt)) return { kind: 'replaced', step: finalVersion }
  let isAllApproved = finalVersion.clauses.approved === finalVersion.clauses.total
  /* Every author agreed and the Doc was not edited since its PDF: nothing to replace (`12s`).
     Edited, it is _Upraveno po schválení_ and the same step goes through (`12q`, cz.vednemesicnik.publikace#101). */
  if (isAllApproved) return finalVersion.docRevisedAt === null ? { kind: 'all-approved' } : null
  /* Not offered before a run takes a clause, where cancelling is the way: a crafted request. */
  if (!isReplaceable(finalVersion)) return { kind: 'gone' }
  return null
}

/** The `_meta.json` a fix wrote anew in place of one gone for good, when it did. */
async function setMetaFile(
  transaction: Database,
  id: string,
  metaFileId: string | undefined,
): Promise<void> {
  if (metaFileId === undefined) return
  await transaction.updateMany(articles, { meta_file_id: metaFileId }, { where: { id } })
}

/** A committed article nobody removed: neither an attempt nor one in the bin. */
const IS_ARTICLE = and(notNull(articles.created_at), isNull(articles.removed_at))

/** Nobody has the article: never taken, or the take was cancelled. */
const NO_TAKE = or(isNull(articles.proofread_at), notNull(articles.proofreading_cancelled_at))

/** `NO_TAKE` for SQL, where `articles` may be joined. */
const NO_TAKE_SQL = sql`(articles.proofread_at IS NULL OR articles.proofreading_cancelled_at IS NOT NULL)`

/** The article's marking that stands: neither cancelled nor replaced by a newer one (`15g`, `12s`). */
function standingVersionOf(
  database: Database,
  articleId: string,
): Promise<FinalVersionsRow | null> {
  return database.findOne(finalVersions, {
    where: { article_id: articleId, cancelled_at: null, replaced_at: null },
  })
}

/** A standing marking, neither cancelled nor replaced, where `final_versions` is joined as `f`. */
const STANDING_F = sql`f.cancelled_at IS NULL AND f.replaced_at IS NULL`

function asArticle(row: ArticleRow): Article {
  if (row.createdAt === null || row.docId === null || row.folderId === null) {
    throw new Error('An attempt was read as an article.')
  }
  return { ...row, createdAt: row.createdAt, docId: row.docId, folderId: row.folderId }
}

/** The articles with their authors and standing markings, in the order of the rows. */
async function withAuthors(
  database: Database,
  rows: readonly ArticlesRow[],
): Promise<ArticleRow[]> {
  if (rows.length === 0) return []
  let ids = rows.map((row) => row.id)
  let authors = await database.findMany(articleAuthors, {
    orderBy: ['position', 'asc'],
    where: inList(articleAuthors.article_id, ids),
  })
  let byArticle = new Map<string, ArticleAuthor[]>()
  for (let author of authors) {
    let id = author.article_id
    byArticle.set(id, [...(byArticle.get(id) ?? []), toAuthor(author)])
  }
  let versions = await standingFinalVersions(database, ids)
  return rows.map((row) => toRow(row, byArticle.get(row.id) ?? [], versions.get(row.id) ?? null))
}

/** What `clauseState` reads of a clause's row. */
function toClauseStatus(row: ArticleClausesRow): ClauseStatus {
  return {
    answeredAt: answeredAtOf(row),
    approvedAt: optionalInstant(row.approved_at),
    archiveFailedAt: optionalInstant(row.archive_failed_at),
    consentVerifiedAt: optionalInstant(row.consent_verified_at),
    isExactConsent: row.is_exact_consent,
    replyMessageId: row.reply_message_id,
    state: row.state,
  }
}

/** One clause as the open row of the issue detail reads it (`12b`). */
function toClauseDetail(row: ArticleClausesRow): ClauseDetail {
  return {
    answeredAt: answeredAtOf(row),
    approvedAt: optionalInstant(row.approved_at),
    archiveError: row.archive_error,
    authorEmail: row.author_email,
    authorName: row.author_name,
    error: row.error,
    id: row.id,
    position: row.position,
    replyReceivedAt: optionalInstant(row.reply_received_at),
    replyText: row.reply_text,
    sentAt: optionalInstant(row.sent_at),
    signature: row.signature,
    state: clauseState(toClauseStatus(row)),
  }
}

/** The clauses of the markings, by the marking's ID and in the authors' order. */
async function clausesByVersion(
  database: Database,
  versions: readonly FinalVersionsRow[],
): Promise<Map<string, ArticleClausesRow[]>> {
  let byVersion = new Map<string, ArticleClausesRow[]>()
  if (versions.length === 0) return byVersion
  let clauses = await database.findMany(articleClauses, {
    orderBy: ['position', 'asc'],
    where: inList(
      articleClauses.final_version_id,
      versions.map((version) => version.id),
    ),
  })
  for (let clause of clauses) {
    let id = clause.final_version_id
    byVersion.set(id, [...(byVersion.get(id) ?? []), clause])
  }
  return byVersion
}

/** The author whose reply has waited in _Ke kontrole_ the longest, if any. */
function reviewAuthorOf(clauses: readonly ArticleClausesRow[]): string | null {
  let [oldest] = clauses
    .filter((clause) => clauseState(toClauseStatus(clause)) === 'review')
    .toSorted((one, other) => {
      let first = one.reply_received_at ?? ''
      let second = other.reply_received_at ?? ''
      /* A stamp's text order is its time order. */
      return first < second ? -1 : Number(first > second)
    })
  return oldest?.author_name ?? null
}

/**
 * The standing marking of each article, with its clauses counted by state. The states come from
 * `clauseState`, so the tag, the queue and the counts read a clause the same way.
 */
async function standingFinalVersions(
  database: Database,
  ids: readonly string[],
): Promise<Map<string, FinalVersion>> {
  let versions = await database.findMany(finalVersions, {
    where: and(
      inList(finalVersions.article_id, ids),
      isNull(finalVersions.cancelled_at),
      isNull(finalVersions.replaced_at),
    ),
  })
  let byVersion = await clausesByVersion(database, versions)
  let byArticle = new Map<string, FinalVersion>()
  for (let version of versions) {
    let clauses = byVersion.get(version.id) ?? []
    byArticle.set(version.article_id, {
      at: Temporal.Instant.from(version.marked_at),
      authors: clauses.map(toClauseDetail),
      clauses: countClauses(clauses.map(toClauseStatus)),
      docRevisedAt: optionalInstant(version.doc_revised_at),
      email: version.marked_by_email,
      isCancellable: !clauses.some((clause) => clause.first_claimed_at !== null),
      isReplacement: version.replaces_version_id !== null,
      name: version.marked_by_name,
      pdfFileId: version.pdf_file_id,
      reviewAuthor: reviewAuthorOf(clauses),
    })
  }
  return byArticle
}

/**
 * Writes the marking and one clause per author, within `transaction`. `replaced` is the marking it
 * takes the place of and its clauses.
 */
async function insertFinalVersion(
  transaction: Database,
  marking: {
    at: Temporal.Instant
    authors: readonly ArticleAuthor[]
    by: { email: string; name: string | null }
    id: string
    pdf: FinalVersionPdf
  },
  replaced: { clauses: readonly ArticleClausesRow[]; id: string } | null,
): Promise<void> {
  let { at, authors, by, id, pdf } = marking
  let versionId = newRowId()
  await transaction.create(finalVersions, {
    article_id: id,
    attempt_key: pdf.attemptKey,
    doc_checked_at: docStamp(pdf),
    doc_modified_at: docStamp(pdf),
    id: versionId,
    marked_at: stamp(at),
    marked_by_email: by.email,
    marked_by_name: by.name,
    pdf_file_id: pdf.fileId,
    pdf_hash: pdf.hash,
    replaces_version_id: replaced?.id ?? null,
  })
  /* The same author by address: the authors are the article's as they are now, and one added
     since has no earlier request to replace. */
  let earlierOf = new Map(
    replaced?.clauses.map((clause) => [clause.author_email.toLowerCase(), clause.id]),
  )
  for (let author of authors) {
    await transaction.create(articleClauses, {
      article_id: id,
      author_email: author.email,
      author_name: author.name,
      clause_key: clauseKey(id, author.position, at),
      final_version_id: versionId,
      id: newRowId(),
      position: author.position,
      replaces_clause_id: earlierOf.get(author.email.toLowerCase()) ?? null,
      /* The author's name as the form took it, as the script writes it. */
      signature: author.name,
    })
  }
}

/**
 * An earlier clause `p` whose author gave consent, as `clauseState` reads _Souhlas udělen_,
 * _Souhlas k archivaci_ and a consent whose archive failed (cz.vednemesicnik.publikace#101).
 */
const GAVE_CONSENT_P = sql`(p.approved_at IS NOT NULL OR (p.state != 'pending' AND (
    p.archive_failed_at IS NOT NULL
    OR (p.reply_message_id IS NOT NULL
        AND (p.consent_verified_at IS NOT NULL OR p.is_exact_consent = 1))
  )))`

/**
 * The clauses that wait on the editors-in-chief, as `clauseState` reads them: an e-mail the Mailer
 * did not confirm with no reply since (`unsent`), a reply in _Ke kontrole_ (`review`) and a
 * failed archive (`unarchived`). Written out for SQL; the tests hold it to `clauseState`.
 */
const WAITS_ON_EDITORS = sql`c.approved_at IS NULL AND c.state != 'pending' AND (
    c.archive_failed_at IS NOT NULL
    OR (c.reply_message_id IS NULL AND c.state = 'failed')
    OR (c.reply_message_id IS NOT NULL AND c.consent_verified_at IS NULL
        AND c.is_exact_consent = 0
        AND (c.answered_message_id IS NULL OR c.answered_message_id != c.reply_message_id))
  )`

/**
 * The markings `f` with at least one clause and every clause approved. Standing or not is the
 * caller's: the print folder keeps a replaced version every author agreed to (cz.vednemesicnik.publikace#110).
 */
export const ALL_CLAUSES_APPROVED_F = sql`EXISTS (SELECT 1 FROM article_clauses c WHERE c.final_version_id = f.id)
  AND NOT EXISTS (SELECT 1 FROM article_clauses c
                  WHERE c.final_version_id = f.id AND c.approved_at IS NULL)`

/**
 * The standing markings `f` that are _Upraveno po schválení_, as `articleState` reads them: every
 * clause approved and a revision of the Doc recorded after the PDF (cz.vednemesicnik.publikace#101). The revision is what
 * the issue detail last found on Drive, so the overview asks nobody. Written out for SQL; the
 * tests hold it to `articleState`.
 */
const REVISED_AFTER_APPROVAL_F = sql`f.doc_revised_at IS NOT NULL AND ${ALL_CLAUSES_APPROVED_F}`

/**
 * The standing markings `f` that are _Schváleno_, as `articleState` reads them: every clause
 * approved and no revision of the Doc since. Written out for SQL; the tests hold it to
 * `articleState`.
 */
const APPROVED_F = sql`f.doc_revised_at IS NULL AND ${ALL_CLAUSES_APPROVED_F}`

/*
 * The clauses that could be in the queue; `isQueuedClause` decides. The clause `including` names
 * comes whatever it is now, approved or in a closed issue: an answer that met either stays on its
 * card until the next load (`13e`), and the typed text with it. In SQL, for the order by an
 * expression and `rowid`.
 */
function clauseQueueCandidates(including: string | null) {
  return sql`SELECT c.*, a.name AS article_name, i.name AS issue_name
    FROM article_clauses c
    JOIN final_versions f ON f.id = c.final_version_id
    JOIN articles a ON a.id = c.article_id
    JOIN issues i ON i.id = a.issue_id
    WHERE c.id = ${including} OR (${STANDING_F} AND i.closed_at IS NULL AND c.approved_at IS NULL
      AND (c.reply_message_id IS NOT NULL OR c.archive_failed_at IS NOT NULL))
    ORDER BY coalesce(c.reply_received_at, c.archive_failed_at), c.rowid`
}

/** What _Ke kontrole_ holds of articles: a reply that waits on a person, and a failed archive. */
function isQueuedClause(row: ArticleClausesRow): boolean {
  let state = clauseState(toClauseStatus(row))
  return state === 'review' || state === 'unarchived'
}

async function byFormKey(database: Database, formKey: string): Promise<ArticleRow | null> {
  let row = await database.findOne(articles, { where: { form_key: formKey } })
  let [article] = await withAuthors(database, row === null ? [] : [row])
  return article ?? null
}

async function byId(database: Database, id: string): Promise<ArticleRow | null> {
  let row = await database.find(articles, id)
  let [article] = await withAuthors(database, row === null ? [] : [row])
  return article ?? null
}

/** The articles a proofreader may take, the panel's number and Portál's card alike. */
async function queueSummaryOf(database: Database): Promise<WaitingSummary> {
  /* In SQL, because the builder has no `min`. A stamp's text order is its time order, so it is the
     earliest handover. */
  let result = await database.exec(
    sql`SELECT count(*) AS count, min(handed_over_at) AS oldest FROM articles
        WHERE created_at IS NOT NULL AND removed_at IS NULL AND ${NO_TAKE_SQL}
          AND issue_id IN (SELECT id FROM issues WHERE closed_at IS NULL)
          AND handed_over_at IS NOT NULL AND handover_cancelled_at IS NULL`,
  )
  let summary = readRow('articles', result.rows?.[0] ?? {})
  return { count: summary.integer('count'), oldestAt: summary.optionalStamp('oldest') }
}

/** The clauses of _Ke kontrole_, the panel's number and Portál's card alike. */
async function reviewSummaryOf(database: Database): Promise<WaitingSummary> {
  let result = await database.exec(clauseQueueCandidates(null))
  return summarize(
    readTableRows(articleClauses, result)
      .filter(isQueuedClause)
      .map((row) => optionalInstant(row.reply_received_at ?? row.archive_failed_at)),
  )
}

/** The later of two stamps, whose text order is their time order. */
function laterStamp(known: string | null, found: string): string {
  return known !== null && known > found ? known : found
}

export function createArticleStore(database: Database): ArticleStore {
  return {
    async abandonedAttempts() {
      /* In SQL, because the builder has no `rowid`, the order the attempts were written in. */
      let result = await database.exec(
        sql`SELECT * FROM articles WHERE created_at IS NULL ORDER BY rowid`,
      )
      return withAuthors(database, readTableRows(articles, result))
    },

    commit(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          await transaction.updateMany(
            articles,
            { cleanup_at: null, created_at: stamp(at) },
            { where: { created_at: null, id } },
          )
          let row = await byId(transaction, id)
          if (row === null) throw new Error('The article was not written.')
          if (row.artworksFolderId === null || row.licencesFolderId === null) {
            throw new Error('An article was committed without its two folders.')
          }
          let artworksLinks = await transaction.count(links, {
            where: { article_id: id, kind: 'artworks' },
          })
          if (artworksLinks === 0) {
            await insertLink(transaction, {
              articleId: id,
              at,
              issueId: row.issueId,
              kind: 'artworks',
            })
          }
          return asArticle(row)
        }),
      )
    },

    async clearMissing(id, kinds) {
      for (let kind of kinds) {
        await oneAtATime(database, () =>
          database.updateMany(articles, { [MISSING_COLUMNS[kind]]: null }, { where: { id } }),
        )
      }
    },

    async countsByIssue() {
      /* In SQL, because the builder has no sum or count per group. */
      let result = await database.exec(
        sql`SELECT issue_id, count(*) AS total,
              sum(id IN (SELECT f.article_id FROM final_versions f
                         WHERE ${STANDING_F} AND ${APPROVED_F})) AS approved
            FROM articles WHERE created_at IS NOT NULL AND removed_at IS NULL GROUP BY issue_id`,
      )
      let counts = new Map<string, ApprovedCount>()
      for (let row of result.rows ?? []) {
        let count = readRow('articles', row)
        counts.set(count.text('issue_id'), {
          approved: count.integer('approved'),
          total: count.integer('total'),
        })
      }
      return counts
    },

    async discard(id) {
      await oneAtATime(database, () =>
        database.deleteMany(articles, { where: { created_at: null, id } }),
      )
    },

    findByFormKey(formKey) {
      return byFormKey(database, formKey)
    },

    findById(id) {
      return byId(database, id)
    },

    async findForQueue(id) {
      let found = await withIssue(database, id)
      /* A cancelled handover counts too: a digest may have told of it. */
      if (found === null || (found.row.handover ?? found.row.cancelledHandover) === null) {
        return null
      }
      return {
        hasFinalVersion: found.row.finalVersion !== null,
        isIssueClosed: found.isClosed,
        issueName: found.issueName,
        name: found.row.name,
      }
    },

    handOver(id, by, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<HandoverOutcome> => {
          /* The announcement stays: it says what the proofreaders last heard, and a handover newer
             than it is new to them (`12n`). */
          let { affectedRows } = await transaction.updateMany(
            articles,
            {
              handed_over_at: stamp(at),
              handed_over_by_email: by.email,
              handed_over_by_name: by.name,
              handover_cancelled_at: null,
            },
            {
              where: and(
                eq(articles.id, id),
                IS_ARTICLE,
                NO_TAKE,
                or(isNull(articles.handed_over_at), notNull(articles.handover_cancelled_at)),
              ),
            },
          )
          return affectedRows > 0 ? { at, kind: 'done' } : refusalOf(await byId(transaction, id))
        }),
      )
    },

    cancelHandover(id, at, handedOverAt) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<HandoverOutcome> => {
          let { affectedRows } = await transaction.updateMany(
            articles,
            { handover_cancelled_at: stamp(at) },
            {
              where: and(
                eq(articles.id, id),
                IS_ARTICLE,
                NO_TAKE,
                handedOverAt === undefined
                  ? notNull(articles.handed_over_at)
                  : eq(articles.handed_over_at, stamp(handedOverAt)),
                isNull(articles.handover_cancelled_at),
              ),
            },
          )
          return affectedRows > 0 ? { at, kind: 'done' } : refusalOf(await byId(transaction, id))
        }),
      )
    },

    restoreHandover(id, cancelledAt) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<HandoverOutcome> => {
          let { affectedRows } = await transaction.updateMany(
            articles,
            { handover_cancelled_at: null },
            {
              where: and(
                eq(articles.id, id),
                IS_ARTICLE,
                NO_TAKE,
                eq(articles.handover_cancelled_at, stamp(cancelledAt)),
              ),
            },
          )
          let row = await byId(transaction, id)
          if (affectedRows > 0 && row !== null && row.handover !== null) {
            return { at: row.handover.at, kind: 'done' }
          }
          return refusalOf(row)
        }),
      )
    },

    async listForDigest() {
      /* In SQL, because the builder has no `rowid`, which decides between two handovers of one
         moment. */
      let result = await database.exec(
        sql`SELECT articles.*, issues.name AS issue_name FROM articles
            JOIN issues ON issues.id = articles.issue_id
            WHERE issues.closed_at IS NULL AND articles.created_at IS NOT NULL
              AND articles.removed_at IS NULL AND ${NO_TAKE_SQL}
              AND articles.handed_over_at IS NOT NULL
              AND (articles.handover_cancelled_at IS NULL
                   OR articles.handover_announced_at IS NOT NULL)
            ORDER BY articles.handed_over_at, articles.rowid`,
      )
      let rows = joinedRows(articles, result)
      let withNames = await withAuthors(
        database,
        rows.map(({ row }) => row),
      )
      return rows.map(({ joined, row }, index) => ({
        announcedAt: optionalInstant(row.handover_announced_at),
        authors: (withNames[index]?.authors ?? []).map((author) => author.name),
        cancelledAt: optionalInstant(row.handover_cancelled_at),
        handedOverAt: joined.stamp('handed_over_at'),
        id: row.id,
        issueName: joined.text('issue_name'),
        name: row.name,
      }))
    },

    async listForQueue() {
      /* In SQL, because the builder has no `rowid`, which decides between two articles of one
         moment. */
      let result = await database.exec(
        sql`SELECT articles.*, issues.name AS issue_name FROM articles
            JOIN issues ON issues.id = articles.issue_id
            WHERE issues.closed_at IS NULL AND articles.created_at IS NOT NULL
              AND articles.removed_at IS NULL
            ORDER BY articles.created_at, articles.rowid`,
      )
      let rows = joinedRows(articles, result)
      let withNames = await withAuthors(
        database,
        rows.map(({ row }) => row),
      )
      return withNames.map(asArticle).map((article, index) => ({
        authors: article.authors.map((author) => author.name),
        cancelledProofreading: article.cancelledProofreading,
        createdAt: article.createdAt,
        docId: article.docId,
        finalVersion: article.finalVersion,
        handover: article.handover,
        id: article.id,
        issueName: rows[index]?.joined.text('issue_name') ?? '',
        name: article.name,
        proofreading: article.proofreading,
      }))
    },

    async queueCount() {
      return (await queueSummaryOf(database)).count
    },

    queueSummary() {
      return queueSummaryOf(database)
    },

    markAnnounced(digest, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          /* Each mark is keyed on the handover the digest spoke of, not on whether it is cancelled
             now: a cancellation or a _Vrátit_ made while the Mailer was sending must still be told
             in the next digest. A newer handover changes `handed_over_at`, so no mark touches it. */
          for (let item of digest.handedOver) {
            await transaction.updateMany(
              articles,
              { handover_announced_at: stamp(at) },
              { where: { handed_over_at: stamp(item.handedOverAt), id: item.id } },
            )
          }
          /* The proofreaders now know the cancelled handover is not theirs: nothing is left to
             tell of it, unless _Vrátit_ brings it back, and then it is new to them. */
          for (let item of digest.cancelled) {
            await transaction.updateMany(
              articles,
              { handover_announced_at: null },
              { where: { handed_over_at: stamp(item.handedOverAt), id: item.id } },
            )
          }
        }),
      )
    },

    async listClausesForRecord(issueId) {
      /* In SQL, for the clause's columns beside those of its marking and its article. */
      let result = await database.exec(
        sql`SELECT c.*, a.name AS article_name, a.doc_id, a.licences_folder_id,
              f.marked_at, f.pdf_file_id, f.pdf_hash
            FROM article_clauses c
            JOIN final_versions f ON f.id = c.final_version_id
            JOIN articles a ON a.id = c.article_id
            WHERE a.issue_id = ${issueId} AND a.created_at IS NOT NULL
              AND a.removed_at IS NULL AND f.cancelled_at IS NULL`,
      )
      return joinedRows(articleClauses, result).map(({ joined, row }) => ({
        ...toClauseStatus(row),
        archiveError: row.archive_error,
        articleName: joined.text('article_name'),
        authorEmail: row.author_email,
        authorName: row.author_name,
        clauseKey: row.clause_key,
        docId: joined.optionalText('doc_id') ?? '',
        error: row.error,
        licencesFolderId: joined.optionalText('licences_folder_id'),
        markedAt: joined.stamp('marked_at'),
        pdfFileId: joined.text('pdf_file_id'),
        pdfHash: joined.text('pdf_hash'),
        position: row.position,
        replyReceivedAt: optionalInstant(row.reply_received_at),
        replyThreadId: row.reply_thread_id,
        sentAt: optionalInstant(row.sent_at),
      }))
    },

    async listCreated(issueId) {
      /* In SQL, because the builder has no `rowid`, which decides between two articles of one
         moment. */
      let result = await database.exec(
        sql`SELECT * FROM articles
            WHERE issue_id = ${issueId} AND created_at IS NOT NULL AND removed_at IS NULL
            ORDER BY created_at DESC, rowid DESC`,
      )
      return (await withAuthors(database, readTableRows(articles, result))).map(asArticle)
    },

    async markForCleanup(id, at) {
      await oneAtATime(database, () =>
        database.updateMany(
          articles,
          { cleanup_at: stamp(at) },
          { where: { created_at: null, id } },
        ),
      )
    },

    async markMissing(id, kinds, at) {
      for (let kind of kinds) {
        let column = MISSING_COLUMNS[kind]
        await oneAtATime(database, () =>
          database.updateMany(
            articles,
            { [column]: stamp(at) },
            { where: and(eq(articles.id, id), isNull(articles[column])) },
          ),
        )
      }
    },

    takeProofreading(id, by, at, shown) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<ProofreadingOutcome> => {
          let found = await withIssue(transaction, id)
          if (found !== null && !found.isClosed) {
            let isHandedOver = found.row.handover !== null
            let standingHandover =
              shown === 'handedOver'
                ? [notNull(articles.handed_over_at), isNull(articles.handover_cancelled_at)]
                : []
            let { affectedRows } = await transaction.updateMany(
              articles,
              {
                proofread_at: stamp(at),
                proofread_by_email: by.email,
                proofread_by_name: by.name,
                proofreading_cancelled_at: null,
              },
              { where: and(eq(articles.id, id), NO_TAKE, ...standingHandover) },
            )
            if (affectedRows > 0) return { at, isHandedOver, kind: 'done' }
          }
          return proofreadingRefusalOf(transaction, id)
        }),
      )
    },

    cancelProofreading(id, at, { owner, proofreadAt } = {}) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<ProofreadingOutcome> => {
          let found = await withIssue(transaction, id)
          if (found !== null && !found.isClosed && found.row.finalVersion === null) {
            let { affectedRows } = await transaction.updateMany(
              articles,
              { proofreading_cancelled_at: stamp(at) },
              {
                where: and(
                  eq(articles.id, id),
                  proofreadAt === undefined
                    ? notNull(articles.proofread_at)
                    : eq(articles.proofread_at, stamp(proofreadAt)),
                  isNull(articles.proofreading_cancelled_at),
                  ...(owner === undefined ? [] : [eq(articles.proofread_by_email, owner)]),
                ),
              },
            )
            if (affectedRows > 0) {
              return { at, isHandedOver: found.row.handover !== null, kind: 'done' }
            }
          }
          return proofreadingRefusalOf(transaction, id)
        }),
      )
    },

    restoreProofreading(id, cancelledAt, { owner } = {}) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<ProofreadingOutcome> => {
          let found = await withIssue(transaction, id)
          if (found !== null && !found.isClosed) {
            let { affectedRows } = await transaction.updateMany(
              articles,
              { proofreading_cancelled_at: null },
              {
                where: and(
                  eq(articles.id, id),
                  eq(articles.proofreading_cancelled_at, stamp(cancelledAt)),
                  ...(owner === undefined ? [] : [eq(articles.proofread_by_email, owner)]),
                ),
              },
            )
            let take = found.row.cancelledProofreading
            if (affectedRows > 0 && take !== null) {
              return { at: take.at, isHandedOver: found.row.handover !== null, kind: 'done' }
            }
          }
          return proofreadingRefusalOf(transaction, id)
        }),
      )
    },

    checkFinalVersion(id, takenAt, owner) {
      return finalVersionRefusalOf(database, id, takenAt, owner)
    },

    markFinalVersion({ at, by, id, owner, pdf, takenAt }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<FinalVersionOutcome> => {
          let refusal = await finalVersionRefusalOf(transaction, id, takenAt, owner)
          if (refusal !== null) return refusal
          let row = await byId(transaction, id)
          if (row === null) return { kind: 'gone' }
          await insertFinalVersion(transaction, { at, authors: row.authors, by, id, pdf }, null)
          return { at, kind: 'done' }
        }),
      )
    },

    cancelFinalVersion(id, at, markedAt, owner) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<CancelFinalOutcome> => {
          /* A marking whose clause a run has taken is refused here, as one past its way back. */
          let refusal = await cancelFinalRefusalOf(transaction, id, markedAt, owner)
          if (refusal !== null) return refusal
          let cancelled = await standingVersionOf(transaction, id)
          if (cancelled === null) return { kind: 'not-final' }
          await transaction.update(finalVersions, cancelled.id, { cancelled_at: stamp(at) })
          await transaction.deleteMany(articleClauses, {
            where: { final_version_id: cancelled.id },
          })
          /* Nobody heard of the new version yet: the one it replaced stands again as it was, its
             clauses where they were (`12s`). */
          let restored =
            cancelled.replaces_version_id === null
              ? null
              : await transaction.update(finalVersions, cancelled.replaces_version_id, {
                  replaced_at: null,
                })
          return {
            kind: 'done',
            pdfFileId: cancelled.pdf_file_id,
            restored: optionalInstant(restored?.marked_at ?? null),
          }
        }),
      )
    },

    checkReplaceFinalVersion(id, markedAt) {
      return replaceFinalRefusalOf(database, id, markedAt)
    },

    replaceFinalVersion({ at, by, id, markedAt, pdf }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<ReplaceFinalOutcome> => {
          let refusal = await replaceFinalRefusalOf(transaction, id, markedAt)
          if (refusal !== null) return refusal
          let row = await byId(transaction, id)
          if (row === null) return { kind: 'gone' }
          let replaced = await standingVersionOf(transaction, id)
          if (replaced === null) return { kind: 'not-final' }
          /* The old marking stops standing first: one standing marking per article. */
          await transaction.update(finalVersions, replaced.id, { replaced_at: stamp(at) })
          let clauses = await transaction.findMany(articleClauses, {
            where: { final_version_id: replaced.id },
          })
          await insertFinalVersion(
            transaction,
            { at, authors: row.authors, by, id, pdf },
            { clauses, id: replaced.id },
          )
          return { at, kind: 'done' }
        }),
      )
    },

    async replacedVersions(id) {
      let versions = await database.findMany(finalVersions, {
        orderBy: ['marked_at', 'desc'],
        where: and(eq(finalVersions.article_id, id), notNull(finalVersions.replaced_at)),
      })
      let byVersion = await clausesByVersion(database, versions)
      return versions.flatMap((version) => {
        let replacedAt = optionalInstant(version.replaced_at)
        if (replacedAt === null) return []
        return {
          at: Temporal.Instant.from(version.marked_at),
          authors: (byVersion.get(version.id) ?? []).map(toClauseDetail),
          email: version.marked_by_email,
          name: version.marked_by_name,
          pdfFileId: version.pdf_file_id,
          replacedAt,
        }
      })
    },

    async listDocCheckTargets(issueId) {
      /* In SQL, because the builder has no `EXISTS`. */
      let result = await database.exec(
        sql`SELECT f.*, a.doc_id
            FROM final_versions f
            JOIN articles a ON a.id = f.article_id
            JOIN issues i ON i.id = a.issue_id
            WHERE ${STANDING_F} AND a.issue_id = ${issueId} AND i.closed_at IS NULL
              AND a.doc_id IS NOT NULL AND ${ALL_CLAUSES_APPROVED_F}`,
      )
      return joinedRows(finalVersions, result).map(({ joined, row }) => {
        let markedAt = Temporal.Instant.from(row.marked_at)
        let baseline = optionalInstant(row.doc_modified_at) ?? markedAt
        return {
          articleId: row.article_id,
          baseline,
          checkedAt: optionalInstant(row.doc_checked_at) ?? baseline,
          docId: joined.text('doc_id'),
          markedAt,
          revisedAt: optionalInstant(row.doc_revised_at),
        }
      })
    },

    async recordDocCheck(articleId, markedAt, found) {
      let { checkedAt, revisedAt } = found
      await oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let version = await standingVersionOf(transaction, articleId)
          if (version === null || version.marked_at !== stamp(markedAt)) return
          await transaction.update(finalVersions, version.id, {
            doc_checked_at: laterStamp(version.doc_checked_at, stamp(checkedAt)),
            doc_revised_at:
              revisedAt === null
                ? version.doc_revised_at
                : laterStamp(version.doc_revised_at, stamp(revisedAt)),
          })
        }),
      )
    },

    async replacingVersionOf(clauseId) {
      let clause = await database.find(articleClauses, clauseId)
      if (clause === null) return null
      let version = await database.find(finalVersions, clause.final_version_id)
      if (version === null || version.replaced_at === null) return null
      let standing = await standingVersionOf(database, version.article_id)
      if (standing === null) return null
      return {
        at: Temporal.Instant.from(standing.marked_at),
        email: standing.marked_by_email,
        name: standing.marked_by_name,
      }
    },

    claimForSending(runKey, at) {
      let lease = stamp(at.subtract({ minutes: CLAIM_MINUTES }))
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          /* Both in SQL, for `rowid` and `EXISTS`. */
          let result = await transaction.exec(
            sql`SELECT c.id FROM article_clauses c
              JOIN final_versions f ON f.id = c.final_version_id
              JOIN articles a ON a.id = c.article_id
              JOIN issues i ON i.id = a.issue_id
              WHERE c.state = 'pending' AND ${STANDING_F} AND i.closed_at IS NULL
                AND a.removed_at IS NULL
                AND (c.claimed_at IS NULL OR c.claimed_at < ${lease})
              ORDER BY f.marked_at, c.rowid
              LIMIT ${CLAIM_LIMIT}`,
          )
          let ids = (result.rows ?? []).map((row) => readRow('article_clauses', row).text('id'))
          if (ids.length === 0) return []
          await transaction.updateMany(
            articleClauses,
            { claim_key: runKey, claimed_at: stamp(at) },
            { where: inList(articleClauses.id, ids) },
          )
          await transaction.updateMany(
            articleClauses,
            { first_claimed_at: stamp(at) },
            { where: and(inList(articleClauses.id, ids), isNull(articleClauses.first_claimed_at)) },
          )
          let claimed = await transaction.exec(
            sql`SELECT c.*, a.name AS article_name, a.doc_id, i.name AS issue_name, f.pdf_file_id,
                f.pdf_hash,
                EXISTS (SELECT 1 FROM article_clauses p
                        WHERE p.id = c.replaces_clause_id AND p.first_claimed_at IS NOT NULL)
                  AS replaces_earlier,
                EXISTS (SELECT 1 FROM article_clauses p
                        WHERE p.id = c.replaces_clause_id AND ${GAVE_CONSENT_P})
                  AS replaces_agreed
              FROM article_clauses c
              JOIN final_versions f ON f.id = c.final_version_id
              JOIN articles a ON a.id = c.article_id
              JOIN issues i ON i.id = a.issue_id
              WHERE c.id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
              ORDER BY f.marked_at, c.rowid`,
          )
          return joinedRows(articleClauses, claimed).map(({ joined, row }) => ({
            articleName: joined.text('article_name'),
            authorEmail: row.author_email,
            authorName: row.author_name,
            clauseKey: row.clause_key,
            docId: joined.text('doc_id'),
            issueName: joined.text('issue_name'),
            pdfFileId: joined.text('pdf_file_id'),
            pdfHash: joined.text('pdf_hash'),
            replacesEarlier: joined.bool('replaces_earlier'),
            replacesAgreed: joined.bool('replaces_agreed'),
            sendKey: sendKey(row.clause_key, row.send_attempt),
            signature: row.signature,
          }))
        }),
      )
    },

    resendClauses(id, markedAt) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<ResendClausesOutcome> => {
          let found = await withIssue(transaction, id)
          if (found === null) return { kind: 'gone' }
          let { isClosed, issueName, row } = found
          if (isClosed) return { issueName, kind: 'closed' }
          let version = await standingVersionOf(transaction, id)
          if (version === null || row.finalVersion?.at.equals(markedAt) !== true) {
            return { kind: 'nothing' }
          }
          /* `isResendable` on the rows: sent or not confirmed, with no reply, consent or failed
             archive. The lease goes too, so the next run takes it; a reply run that held it and
             reports after this is answered `unknown`, and the next one reads the same reply
             again. */
          let clauses = await transaction.findMany(articleClauses, {
            where: and(
              eq(articleClauses.final_version_id, version.id),
              ne(articleClauses.state, 'pending'),
              isNull(articleClauses.approved_at),
              isNull(articleClauses.archive_failed_at),
              isNull(articleClauses.reply_message_id),
            ),
          })
          for (let clause of clauses) {
            await transaction.update(articleClauses, clause.id, {
              claimed_at: null,
              error: null,
              send_attempt: clause.send_attempt + 1,
              sent_at: null,
              state: 'pending',
            })
          }
          return clauses.length === 0
            ? { kind: 'nothing' }
            : { count: clauses.length, kind: 'done' }
        }),
      )
    },

    recordSending(runKey, key, outcome, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let clause = await transaction.findOne(articleClauses, {
            where: { claim_key: runKey, clause_key: key },
          })
          if (clause === null) return 'unknown'
          /* A clause with a reply was claimed to be asked about, not sent, so a sending result does
             not touch it. */
          if (clause.reply_message_id !== null) return 'done'
          /* Reported, so the lease ends. A clause already sent stays sent: a clause reported twice
             in one report cannot turn it into a failure. */
          if (outcome.kind === 'sent') {
            await transaction.update(articleClauses, clause.id, {
              claimed_at: null,
              error: null,
              sent_at: clause.sent_at ?? stamp(at),
              state: 'sent',
            })
          } else if (clause.state !== 'sent') {
            await transaction.update(articleClauses, clause.id, {
              claimed_at: null,
              error: outcome.error,
              state: 'failed',
            })
          }
          return 'done'
        }),
      )
    },

    claimForReplies(runKey, at) {
      let lease = stamp(at.subtract({ minutes: CLAIM_MINUTES }))
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          /* Both in SQL, for the order by an expression and `rowid`. */
          let result = await transaction.exec(
            sql`SELECT c.id FROM article_clauses c
              JOIN final_versions f ON f.id = c.final_version_id
              JOIN articles a ON a.id = c.article_id
              JOIN issues i ON i.id = a.issue_id
              WHERE c.state != 'pending' AND c.approved_at IS NULL AND ${STANDING_F}
                AND i.closed_at IS NULL AND a.removed_at IS NULL
                AND (c.claimed_at IS NULL OR c.claimed_at < ${lease})
              ORDER BY coalesce(c.checked_at, ''), c.rowid
              LIMIT ${REPLY_CLAIM_LIMIT}`,
          )
          let ids = (result.rows ?? []).map((row) => readRow('article_clauses', row).text('id'))
          if (ids.length === 0) return []
          await transaction.updateMany(
            articleClauses,
            { claim_key: runKey, claimed_at: stamp(at) },
            { where: inList(articleClauses.id, ids) },
          )
          let claimed = await transaction.exec(
            sql`SELECT c.*, a.name AS article_name, i.name AS issue_name,
                CASE WHEN a.licences_folder_missing_at IS NULL THEN a.licences_folder_id END
                  AS licences_folder_id
              FROM article_clauses c
              JOIN articles a ON a.id = c.article_id
              JOIN issues i ON i.id = a.issue_id
              WHERE c.id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))
              ORDER BY coalesce(c.checked_at, ''), c.rowid`,
          )
          return joinedRows(articleClauses, claimed).map(({ joined, row }) => ({
            articleName: joined.text('article_name'),
            authorEmail: row.author_email,
            authorName: row.author_name,
            clauseKey: row.clause_key,
            isVerified: row.consent_verified_at !== null,
            issueName: joined.text('issue_name'),
            licencesFolderId: joined.optionalText('licences_folder_id'),
          }))
        }),
      )
    },

    recordReply(runKey, key, report, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<ReplyAnswer> => {
          let clause = await transaction.findOne(articleClauses, {
            where: { claim_key: runKey, clause_key: key },
          })
          /* A clause still to send was claimed for sending, and has no reply to report. */
          if (clause === null || clause.state === 'pending') return 'unknown'
          let { id } = clause
          let version = await transaction.find(finalVersions, clause.final_version_id)
          /* A newer version replaced this one while the run held it: the clause stays as it stood
             then, and a conversation the job archived for it is binned, as nothing counts it. */
          if (version !== null && version.replaced_at !== null) {
            await transaction.update(articleClauses, id, { claimed_at: null })
            return report.state !== 'failed' &&
              report.state !== 'no_reply' &&
              report.archive !== null &&
              'fileId' in report.archive
              ? 'superseded'
              : 'accepted'
          }
          let decision = decideReport({ ...toClauseStatus(clause), discardedAt: null }, report, at)
          let { reply } = decision.patch
          await applyConsentPatch(transaction, 'clauses', id, decision.patch)
          /* A reply to an e-mail the Mailer did not confirm shows that it went after all, by the
             time the reply came at the latest. */
          if (reply !== undefined && clause.state === 'failed') {
            await transaction.update(articleClauses, id, {
              error: null,
              sent_at: clause.sent_at ?? stamp(reply.receivedAt),
              state: 'sent',
            })
          }
          /* Reported, so the next run may take it; the key stays for a repeat of this report. */
          await transaction.update(articleClauses, id, { claimed_at: null })
          return decision.answer
        }),
      )
    },

    verifyClause(id, replyMessageId, editor, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let clause = await transaction.find(articleClauses, id)
          if (clause === null || clauseState(toClauseStatus(clause)) !== 'review') return false
          /* The reply the editor read, not one that arrived after the page was drawn. */
          if (clause.reply_message_id !== replyMessageId) return false
          let version = await standingVersionOf(transaction, clause.article_id)
          if (version === null || version.id !== clause.final_version_id) return false
          let article = await transaction.find(articles, clause.article_id)
          let issue = article === null ? null : await transaction.find(issues, article.issue_id)
          if (issue === null || issue.closed_at !== null) return false
          await transaction.update(articleClauses, id, {
            consent_verified_at: stamp(at),
            consent_verified_by_email: editor.email,
            consent_verified_by_name: editor.displayName,
          })
          return true
        }),
      )
    },

    undoClauseVerification(id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let clause = await transaction.find(articleClauses, id)
          if (clause === null || clause.consent_verified_at === null) return false
          /* Only in the window `13b` gives it: once the archive failed, the decision stands (`13c`). */
          if (clause.approved_at !== null || clause.archive_failed_at !== null) return false
          let version = await standingVersionOf(transaction, clause.article_id)
          if (version === null || version.id !== clause.final_version_id) return false
          await transaction.update(articleClauses, id, {
            consent_verified_at: null,
            consent_verified_by_email: null,
            consent_verified_by_name: null,
          })
          return true
        }),
      )
    },

    async reviewQueue(including) {
      let result = await database.exec(clauseQueueCandidates(including ?? null))
      return joinedRows(articleClauses, result)
        .filter(({ row }) => row.id === including || isQueuedClause(row))
        .map(({ joined, row }) => ({
          ...toClauseStatus(row),
          archiveError: row.archive_error,
          articleId: row.article_id,
          articleName: joined.text('article_name'),
          authorEmail: row.author_email,
          authorName: row.author_name,
          consentVerifiedByName: row.consent_verified_by_name,
          id: row.id,
          issueName: joined.text('issue_name'),
          replyReceivedAt: optionalInstant(row.reply_received_at),
          replyText: row.reply_text,
        }))
    },

    async reviewCount() {
      return (await reviewSummaryOf(database)).count
    },

    reviewSummary() {
      return reviewSummaryOf(database)
    },

    async markWelcome(articleId, position, outcome, at) {
      await oneAtATime(database, () =>
        outcome === 'sent'
          ? database.updateMany(
              articleAuthors,
              { welcome_failed_at: null, welcome_sent_at: stamp(at) },
              { where: { article_id: articleId, position } },
            )
          : database.updateMany(
              articleAuthors,
              { welcome_failed_at: stamp(at) },
              { where: { article_id: articleId, position, welcome_sent_at: null } },
            ),
      )
    },

    async waitingCountsByIssue() {
      /* The tag and the missing folder are two items, as `01d` adds them: an article in _Chyba_
         whose folder is in the bin waits on two steps, a reply and a restore. An article has one
         tag, and a waiting clause rules out every clause approved, so the two sets of tags never
         meet. With the issue folder in the bin its one Callout stands for every folder in it, so
         the articles' missing folders are not counted beside it (`12j`). In SQL, because the
         builder has no sum per group. */
      let result = await database.exec(
        sql`SELECT issue_id, sum(is_missing) + sum(is_tagged) AS count FROM (
              SELECT issue_id,
                (issue_id NOT IN (SELECT id FROM issues WHERE folder_missing_at IS NOT NULL)
                  AND (folder_missing_at IS NOT NULL
                    OR artworks_folder_missing_at IS NOT NULL
                    OR licences_folder_missing_at IS NOT NULL)) AS is_missing,
                (id IN (SELECT c.article_id FROM article_clauses c
                        JOIN final_versions f ON f.id = c.final_version_id
                        WHERE ${STANDING_F} AND ${WAITS_ON_EDITORS})
                  OR id IN (SELECT f.article_id FROM final_versions f
                            WHERE ${STANDING_F} AND ${REVISED_AFTER_APPROVAL_F})) AS is_tagged
              FROM articles WHERE created_at IS NOT NULL AND removed_at IS NULL
            )
            GROUP BY issue_id
            HAVING count > 0`,
      )
      return new Map(
        (result.rows ?? []).map((row) => {
          let count = readRow('articles', row)
          return [count.text('issue_id'), count.integer('count')]
        }),
      )
    },

    async pendingCleanups() {
      /* In SQL, because the builder has no `rowid`, the order the attempts were written in. */
      let result = await database.exec(
        sql`SELECT * FROM articles WHERE created_at IS NULL AND cleanup_at IS NOT NULL ORDER BY rowid`,
      )
      return withAuthors(database, readTableRows(articles, result))
    },

    recentAttempts(linkId, since) {
      return database.count(articles, {
        where: and(eq(articles.link_id, linkId), gte(articles.started_at, stamp(since))),
      })
    },

    async setDriveId(id, kind, fileId) {
      let column = FILE_COLUMNS[kind]
      await oneAtATime(database, () =>
        database.updateMany(
          articles,
          { [column]: fileId },
          { where: and(eq(articles.id, id), isNull(articles[column])) },
        ),
      )
    },

    markRemoved(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<RemoveArticleOutcome> => {
          let found = await withIssue(transaction, id)
          if (found === null) return { kind: 'already-removed' }
          let { isClosed, issueName, row } = found
          if (isClosed) return { issueName, kind: 'closed' }
          if (row.proofreading !== null) return { kind: 'proofreading', step: row.proofreading }
          if (row.finalVersion !== null) return { kind: 'too-late' }
          /* A batch the provider's page started and has not committed yet counts: its licences are
             on their way into the folder that would go to the bin. One left to the cleanup does not. */
          let batches = await transaction.count(artworkBatches, {
            where: and(
              eq(artworkBatches.article_id, id),
              isNull(artworkBatches.discarded_at),
              or(notNull(artworkBatches.created_at), isNull(artworkBatches.cleanup_at)),
            ),
          })
          if (batches > 0) return { kind: 'has-artworks' }
          await transaction.update(articles, id, { removed_at: stamp(at) })
          await transaction.updateMany(
            artworks,
            { removed_at: stamp(at) },
            { where: { article_id: id, batch_id: null, removed_at: null } },
          )
          return { kind: 'removed' }
        }),
      )
    },

    unmarkRemoved(id, at) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          await transaction.updateMany(
            artworks,
            { removed_at: null },
            { where: { article_id: id, batch_id: null, removed_at: stamp(at) } },
          )
          await transaction.updateMany(
            articles,
            { removed_at: null },
            { where: { id, removed_at: stamp(at) } },
          )
        }),
      )
    },

    rename(input) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<RenameArticleOutcome> => {
          let found = await withIssue(transaction, input.id)
          if (found === null) return { kind: 'gone' }
          let { isClosed, issueName, row } = found
          if (isClosed) return { issueName, kind: 'closed' }
          if (row.finalVersion !== null) return { kind: 'final-version', step: row.finalVersion }
          if (row.name !== input.shownName) return { kind: 'renamed-meanwhile' }
          await transaction.update(articles, input.id, { name: input.name })
          await setMetaFile(transaction, input.id, input.metaFileId)
          return { kind: 'renamed' }
        }),
      )
    },

    replaceAuthors(input) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<EditAuthorsOutcome> => {
          let found = await withIssue(transaction, input.id)
          if (found === null) return { kind: 'gone' }
          let { isClosed, issueName, row } = found
          if (isClosed) return { issueName, kind: 'closed' }
          if (row.finalVersion !== null) return { kind: 'final-version' }

          let rows = await transaction.findMany(articleAuthors, {
            where: { article_id: input.id },
          })
          let before = new Map(rows.map((author) => [author.email.toLowerCase(), author]))
          let welcome: number[] = []
          await transaction.deleteMany(articleAuthors, { where: { article_id: input.id } })
          for (let [index, author] of input.authors.entries()) {
            let position = index + 1
            let kept = before.get(author.email.toLowerCase())
            if (kept === undefined) welcome.push(position)
            await transaction.create(articleAuthors, {
              article_id: input.id,
              email: author.email,
              name: author.name,
              position,
              welcome_failed_at: kept?.welcome_failed_at ?? null,
              welcome_sent_at: kept?.welcome_sent_at ?? null,
            })
          }
          await setMetaFile(transaction, input.id, input.metaFileId)
          return { kind: 'saved', welcome }
        }),
      )
    },

    correctAuthors(input) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<EditAuthorsOutcome> => {
          let found = await withIssue(transaction, input.id)
          if (found === null) return { kind: 'gone' }
          let { isClosed, issueName, row } = found
          if (isClosed) return { issueName, kind: 'closed' }
          let version = await standingVersionOf(transaction, input.id)
          if (version === null || row.finalVersion?.at.equals(input.markedAt) !== true) {
            let shown = await transaction.findOne(finalVersions, {
              where: { article_id: input.id, marked_at: stamp(input.markedAt) },
            })
            let isCancelled = shown !== null && shown.cancelled_at !== null
            return isCancelled ? { kind: 'cancelled' } : { kind: 'final-version' }
          }

          let clauses = await transaction.findMany(articleClauses, {
            where: { final_version_id: version.id },
          })
          let byClauseId = new Map(clauses.map((clause) => [clause.id, clause]))
          /* Every clause first, so one that agreed meanwhile leaves the others unwritten too: the
             dialog is one step (`12y`). */
          for (let correction of input.corrections) {
            let clause = byClauseId.get(correction.clauseId)
            if (clause === undefined) return { kind: 'final-version' }
            let detail = toClauseDetail(clause)
            if (isAgreed(detail.state)) {
              return {
                agreedAt: detail.approvedAt ?? detail.replyReceivedAt,
                kind: 'agreed',
                name: detail.authorName,
              }
            }
          }

          let count = 0
          for (let correction of input.corrections) {
            let clause = byClauseId.get(correction.clauseId)
            if (clause === undefined) continue
            let { email, name } = correction
            if (clause.author_name === name && clause.author_email === email) continue
            let { position } = clause
            /* The claim key stays: `first_claimed_at` needs it, and says an e-mail may have gone,
               which still forbids cancelling the marking (`15g`). */
            await transaction.update(articleClauses, clause.id, {
              answered_at: null,
              answered_message_id: null,
              author_email: email,
              author_name: name,
              checked_at: null,
              claimed_at: null,
              clause_key: correctedClauseKey(input.id, position, input.markedAt, input.at),
              consent_verified_at: null,
              consent_verified_by_email: null,
              consent_verified_by_name: null,
              error: null,
              is_exact_consent: false,
              reply_message_id: null,
              reply_received_at: null,
              reply_text: null,
              reply_thread_id: null,
              send_attempt: 1,
              sent_at: null,
              signature: name,
              state: 'pending',
            })
            await transaction.updateMany(
              articleAuthors,
              { email, name },
              { where: { article_id: input.id, position } },
            )
            count += 1
          }
          await setMetaFile(transaction, input.id, input.metaFileId)
          return { count, kind: 'corrected' }
        }),
      )
    },

    startAttempt(attempt) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let existing = await byFormKey(transaction, attempt.formKey)
          if (existing !== null) return { attempt: existing, isNew: false }
          let issue = await transaction.find(issues, attempt.issueId)
          if (issue !== null && issue.removed_at !== null) return 'issue-removed' as const

          let id = newRowId()
          await transaction.create(articles, {
            form_key: attempt.formKey,
            id,
            issue_id: attempt.issueId,
            link_id: attempt.linkId,
            name: attempt.name,
            started_at: stamp(attempt.at),
          })
          for (let [index, author] of attempt.authors.entries()) {
            await transaction.create(articleAuthors, {
              article_id: id,
              email: author.email,
              name: author.name,
              position: index + 1,
            })
          }
          let row = await byId(transaction, id)
          if (row === null) throw new Error('The attempt was not written.')
          return { attempt: row, isNew: true }
        }),
      )
    },
  }
}
