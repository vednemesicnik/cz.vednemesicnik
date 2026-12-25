import type { WantedArticle } from '../data/print-handoff.server.ts'
import { EDIT_LISTED_MINUTES, textDraftTag, textWaitingTag } from '../domain/print-handoff.ts'
import type { PrintDrive } from '../drive/print-drive.server.ts'
import type { PrintFile } from '../drive/print-files.server.ts'
import { attempt } from './attempt.ts'

/** Whether Drive had the time to list what happened at `at` by the moment `now`. */
export function isListedBy(now: Temporal.Instant, at: Temporal.Instant): boolean {
  return Temporal.Instant.compare(at.add({ minutes: EDIT_LISTED_MINUTES }), now) <= 0
}

/** What `work` comes to; when it fails, the copy does not stay beside the designer's text. */
export async function orBinned<Result>(
  {
    articleId,
    copy,
    failures,
    files,
  }: {
    articleId: string
    copy: PrintFile
    failures: string[]
    files: PrintDrive['files']
  },
  work: () => Promise<Result>,
): Promise<Result> {
  try {
    return await work()
  } catch (error) {
    await attempt(failures, `draft of article ${articleId}`, () => files.bin(copy.id))
    throw error
  }
}

type CopyRequest = {
  article: Pick<WantedArticle, 'articleId' | 'docId'>
  failures: string[]
  folderId: string
  /** Of the content just found to be the approved one, `null` when nothing was compared. */
  revisionId: string | null
  startedAt: Temporal.Instant
  text: NonNullable<WantedArticle['text']>
}

/**
 * A copy of the Doc that holds the approved version and nothing newer, for a Doc this run has just
 * found unchanged. `null` while no copy is known to be one, which is no failure: a later run asks again.
 *
 * Drive lists an edit minutes after a copy already has it, so its times say nothing of a fresh copy. A
 * content that can be compared is read again once the copy exists. For any other Doc the copy waits
 * instead: it does not change any more, and by a later run Drive lists every edit made before it. Waiting
 * before the copy would help nothing, since an edit made just before that later run would slip in too.
 */
export function approvedCopy(
  drive: Pick<PrintDrive, 'docChanges' | 'files'>,
  request: CopyRequest,
): Promise<PrintFile | null> {
  return request.text.contentHash === null
    ? waitedCopy(drive.files, request)
    : comparedCopy(drive, request)
}

async function copyOf(
  files: PrintDrive['files'],
  { article, folderId }: CopyRequest,
  tag: string,
): Promise<PrintFile> {
  let copied = await files.copy(article.docId, { name: tag, parentId: folderId, tag })
  if (copied.kind !== 'done') throw new Error(copied.error)
  return copied.file
}

/** An edit taken back meanwhile leaves the content as it was, and only the `revisionId` tells of it. */
async function comparedCopy(
  { docChanges, files }: Pick<PrintDrive, 'docChanges' | 'files'>,
  request: CopyRequest,
): Promise<PrintFile | null> {
  let { article, failures, revisionId, text } = request
  let { articleId, docId } = article
  let copy = await copyOf(files, request, textDraftTag(articleId))
  let after = await orBinned({ articleId, copy, failures, files }, async () => {
    let content = await docChanges.contentOf(docId)
    if (content.kind === 'unavailable')
      throw new Error('the Doc was not read again after it was copied')
    return content
  })
  if (after.hash === text.contentHash && after.revisionId === revisionId) return copy
  console.warn(`[jobs] the Doc of article ${articleId} changed while it was being copied`)
  await files.bin(copy.id)
  return null
}

/** The copy waits in the bin, where nobody takes it for the article's text. */
async function waitedCopy(
  files: PrintDrive['files'],
  request: CopyRequest,
): Promise<PrintFile | null> {
  let { article, folderId, startedAt, text } = request
  let tag = textWaitingTag(article.articleId, text.finalVersionId)
  let copies = await files.taggedIn(folderId, tag)
  let ready = copies.find((copy) => isListedBy(startedAt, copy.createdAt))
  if (ready !== undefined) {
    if (ready.isBinned) await files.restore(ready.id)
    return ready
  }
  if (copies.length === 0) {
    let copy = await copyOf(files, request, tag)
    await files.bin(copy.id)
  }
  return null
}
