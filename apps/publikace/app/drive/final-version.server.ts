import { createHash } from 'node:crypto'

import type {
  CancelFinalOutcome,
  FinalVersionOutcome,
  FinalVersionPdf,
  ReplaceFinalOutcome,
} from '../data/articles.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { laterOf } from '../domain/time.ts'
import type { ArtworksSetup } from './artworks-setup.server.ts'
import type { DocChanges, DocContent } from './doc-changes.server.ts'
import type { DocComments } from './doc-comments.server.ts'
import { logDriveFailure } from './log.server.ts'
import { createLock } from './one-at-a-time.server.ts'

/**
 * _Označit finální verzi_, a new version in its place (`12r`, cz.vednemesicnik.publikace#90) and the cancel on Drive (`15f`,
 * `15g`, cz.vednemesicnik.publikace#88): the article's Doc as it is,
 * exported to PDF and stored as `<sha256>.pdf` in the article folder, as `mark-for-finalization.gs`
 * does for the issues made before the app. The database is written only once the PDF exists, and
 * the PDF goes to the bin when the database refuses it: all or nothing (`11c`).
 *
 * The PDF is never reused by its hash. An export of the same Doc rarely gives the same bytes, and
 * a cancel would otherwise bin a file an earlier marking still points to.
 */

export type FinalVersionSetup = Pick<
  ArtworksSetup,
  'articles' | 'docChanges' | 'docComments' | 'files' | 'now' | 'reportError' | 'token'
>

/**
 * What marking came to. `done` is recorded; the rest wrote nothing and say why: the database
 * refused (somebody changed the article meanwhile), the account is not connected, the article
 * folder or the Doc is gone, a suggestion in the Doc waits to be accepted or rejected, or Google did
 * not answer.
 */
export type StoreFinalOutcome<Refusal> =
  | { at: Temporal.Instant; kind: 'done' }
  | { kind: 'refused'; refusal: Refusal }
  | { kind: 'account' }
  | { kind: 'doc-missing' }
  | { kind: 'folder-missing' }
  | { kind: 'open-suggestions' }
  | { kind: 'unavailable' }

export type MarkFinalOutcome = StoreFinalOutcome<Exclude<FinalVersionOutcome, { kind: 'done' }>>

export type ReplaceFinalStepOutcome = StoreFinalOutcome<
  Exclude<ReplaceFinalOutcome, { kind: 'done' }>
>

/** `restored` is the time of the marking that stands again, once the cancelled one replaced it. */
export type CancelFinalStepOutcome =
  | { kind: 'done'; restored: Temporal.Instant | null }
  | { kind: 'refused'; refusal: Exclude<CancelFinalOutcome, { kind: 'done' }> }
  | { kind: 'unavailable' }

const lock = createLock()

export function markFinalVersion(
  setup: FinalVersionSetup,
  input: {
    by: { email: string; name: string | null }
    id: string
    owner?: string
    takenAt: Temporal.Instant
  },
): Promise<MarkFinalOutcome> {
  return lock(`final-version:${input.id}`, () =>
    storeFinalVersion(setup, input.id, {
      check: () => setup.articles.checkFinalVersion(input.id, input.takenAt, input.owner),
      gone: { kind: 'gone' },
      record: (pdf, at) =>
        setup.articles.markFinalVersion({
          at,
          by: input.by,
          id: input.id,
          owner: input.owner,
          pdf,
          takenAt: input.takenAt,
        }),
    }),
  )
}

/**
 * _Označit novou finální verzi_ (`12r`): a new PDF of the Doc and new clauses in place of the
 * marking made at `markedAt`, all or nothing as the first marking is (`11c`).
 */
export function replaceFinalVersion(
  setup: FinalVersionSetup,
  input: { by: { email: string; name: string | null }; id: string; markedAt: Temporal.Instant },
): Promise<ReplaceFinalStepOutcome> {
  return lock(`final-version:${input.id}`, () =>
    storeFinalVersion(setup, input.id, {
      check: () => setup.articles.checkReplaceFinalVersion(input.id, input.markedAt),
      gone: { kind: 'gone' },
      record: (pdf, at) =>
        setup.articles.replaceFinalVersion({
          at,
          by: input.by,
          id: input.id,
          markedAt: input.markedAt,
          pdf,
        }),
    }),
  )
}

/**
 * The PDF of the Doc as it is, stored in the article folder, then the record. `check` is read
 * before Drive is asked for anything and `record` makes the same checks again in its transaction.
 */
async function storeFinalVersion<Refusal extends { kind: string }>(
  setup: FinalVersionSetup,
  id: string,
  steps: {
    check: () => Promise<Refusal | null>
    /** What an article that is no longer there answers. */
    gone: Refusal
    record: (
      pdf: FinalVersionPdf,
      at: Temporal.Instant,
    ) => Promise<{ at: Temporal.Instant; kind: 'done' } | Refusal>
  },
): Promise<StoreFinalOutcome<Refusal>> {
  let refusal = await steps.check()
  if (refusal !== null) return { kind: 'refused', refusal }
  let article = await setup.articles.findById(id)
  if (article === null || article.docId === null || article.folderId === null) {
    return { kind: 'refused', refusal: steps.gone }
  }
  if (article.missing.article !== null) return { kind: 'folder-missing' }

  let token = await setup.token()
  if (!token.ok)
    return token.reason === 'unavailable' ? { kind: 'unavailable' } : { kind: 'account' }
  let files = setup.files(token.accessToken)

  /* Gone is told apart from a Drive that does not answer, so the Callout says what to restore. */
  let folder = await files.placeOf(article.folderId)
  if (folder.kind === 'unavailable') return { kind: 'unavailable' }
  if (folder.kind === 'gone') {
    await setup.articles.markMissing(id, ['article'], setup.now())
    return { kind: 'folder-missing' }
  }
  let doc = await files.placeOf(article.docId)
  if (doc.kind === 'unavailable') return { kind: 'unavailable' }
  if (doc.kind === 'gone') return { kind: 'doc-missing' }

  /* Read before the export, so that an edit made during it is later (cz.vednemesicnik.publikace#101). */
  let { modifiedAt } = doc
  if (modifiedAt === null) return { kind: 'unavailable' }

  /* The PDF prints an open suggestion and the print folder's copy leaves it out, so the authors would
     agree to other words than the ones printed. Asked on both sides of the export: one rejected
     while Google makes the PDF is found before it, one added meanwhile after it. */
  let { docId } = article
  let docs = {
    changes: setup.docChanges(token.accessToken),
    comments: setup.docComments(token.accessToken),
  }
  let before = await markableContent(docs, docId, 'content')
  if (before.kind !== 'read') return before
  let pdf = await files.exportPdf(docId)
  if (pdf === null) return { kind: 'unavailable' }
  let after = await markableContent(docs, docId, 'suggestions')
  if (after.kind !== 'read') return after

  /* A Doc touched while Google made the PDF may not be what is in it, even one that reads the same
     again, so nothing is kept to compare with and the edit's revision counts. */
  let docContentHash = before.revisionId === after.revisionId ? after.hash : null
  if (docContentHash === null) {
    console.warn(`[final-version] article ${id} has no content to compare a later revision with`)
  }

  /* From here on a revision counts as an edit the PDF may not have. Drive moves `modifiedTime` minutes
     late, so an edit made just before the marking would count too. Where no content can overrule that,
     the time Google gave the first reading is the start, which is still before the export. It is never
     the app's own clock: one running fast would hide an edit made right after the marking. */
  let docModifiedAt = docContentHash === null ? laterOf(modifiedAt, before.readAt) : modifiedAt

  let hash = createHash('sha256').update(pdf).digest('hex')
  let attemptKey = `final-version:${id}:${newKey()}`
  let stored = await files.upload(
    article.folderId,
    `${hash}.pdf`,
    'application/pdf',
    pdf,
    attemptKey,
  )
  if (!stored.ok) {
    await binAttempt(setup, article.folderId, attemptKey, null)
    return { kind: 'unavailable' }
  }

  /* A record that refuses or throws leaves no PDF behind it: all or nothing (`11c`). */
  let outcome: { at: Temporal.Instant; kind: 'done' } | Refusal
  try {
    outcome = await steps.record(
      { attemptKey, docContentHash, docModifiedAt, fileId: stored.id, hash },
      setup.now(),
    )
  } catch (error) {
    /* A transaction that throws is rolled back; the read makes sure before the PDF goes. */
    let current = await setup.articles.findById(id)
    if (current?.finalVersion?.pdfFileId !== stored.id) {
      await binAttempt(setup, article.folderId, attemptKey, stored.id)
    }
    throw error
  }
  if (isDone(outcome)) return outcome
  await binAttempt(setup, article.folderId, attemptKey, stored.id)
  return { kind: 'refused', refusal: outcome }
}

/**
 * The Doc's content, once no suggestion waits in it. Both are asked of Google, and either without an
 * answer stops the marking: a version with nothing to compare with would lose its approval to the
 * first suggestion, and nobody would know why.
 *
 * `first` keeps the suggestions between the two readings of the content, so one `revisionId` on both
 * says that they did not move either.
 */
async function markableContent(
  docs: { changes: DocChanges; comments: DocComments },
  docId: string,
  first: 'content' | 'suggestions',
): Promise<DocContent | { kind: 'open-suggestions' }> {
  let content = first === 'content' ? await docs.changes.contentOf(docId) : null
  let hasSuggestions = await docs.comments.hasOpenSuggestions(docId)
  if (hasSuggestions === null) return { kind: 'unavailable' }
  if (hasSuggestions) return { kind: 'open-suggestions' }
  return content ?? docs.changes.contentOf(docId)
}

function isDone<Refusal extends { kind: string }>(
  outcome: { at: Temporal.Instant; kind: 'done' } | Refusal,
): outcome is { at: Temporal.Instant; kind: 'done' } {
  return outcome.kind === 'done'
}

/**
 * Puts a marking's PDF in the bin, by its ID and by the attempt's tag, which covers an upload whose
 * answer was lost on the way. A PDF that does not reach the bin is no harm: no record points to it.
 */
async function binAttempt(
  setup: FinalVersionSetup,
  folderId: string,
  attemptKey: string,
  fileId: string | null,
): Promise<void> {
  let token = await setup.token()
  if (!token.ok) return
  let files = setup.files(token.accessToken)
  let ids = new Set(fileId === null ? [] : [fileId])
  for (let id of (await files.findTagged(folderId, attemptKey)) ?? []) ids.add(id)
  for (let id of ids) {
    if (!(await files.trash(id)))
      logDriveFailure('a final version PDF was not moved to the bin', id)
  }
}

/**
 * _Zrušit finální verzi_ (`15g`): the record first, then the PDF to the bin. The record is what
 * decides against a run of the job taking a clause at the same moment; binning first would hand
 * that run a PDF in the bin, and if Drive then did not take it back out, the only copy of the
 * version the authors are asked about would be lost with the bin. A PDF that does not reach the
 * bin after the record is cancelled is only a file nothing points to, and is logged.
 */
export function cancelFinalVersion(
  setup: FinalVersionSetup,
  input: { id: string; markedAt: Temporal.Instant; owner?: string },
): Promise<CancelFinalStepOutcome> {
  return lock(`final-version:${input.id}`, () => cancel(setup, input))
}

async function cancel(
  setup: FinalVersionSetup,
  input: Parameters<typeof cancelFinalVersion>[1],
): Promise<CancelFinalStepOutcome> {
  let outcome: CancelFinalOutcome
  try {
    outcome = await setup.articles.cancelFinalVersion(
      input.id,
      setup.now(),
      input.markedAt,
      input.owner,
    )
  } catch (error) {
    /* Rolled back with the transaction: the marking stands whole and the toast says to try
       again. Logged and reported, so a cancel that keeps failing is seen. */
    console.error(`[final-version] the cancel of article ${input.id} was not written:`, error)
    setup.reportError?.(error, 'data')
    return { kind: 'unavailable' }
  }
  if (outcome.kind !== 'done') return { kind: 'refused', refusal: outcome }

  let token = await setup.token()
  let isBinned = token.ok && (await setup.files(token.accessToken).trash(outcome.pdfFileId))
  if (!isBinned) {
    logDriveFailure('a cancelled final version PDF was not moved to the bin', outcome.pdfFileId)
  }
  return { kind: 'done', restored: outcome.restored }
}
