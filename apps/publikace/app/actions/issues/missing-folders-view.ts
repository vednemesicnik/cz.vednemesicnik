import type { ArticleRow, MissingFolders } from '../../data/articles.server.ts'
import type { BatchRow } from '../../data/artworks.server.ts'
import {
  missingFoldersHeading,
  missingFoldersLines,
  type SubfolderKind,
} from '../../domain/article-folders.ts'
import { isAwaitingConsent, isMailError } from '../../domain/artwork.ts'
import { issueFolderHeading, issueFolderText, shownIssueMark } from '../../domain/issue-folders.ts'
import { folderUrl, type Issue } from '../../domain/issue.ts'
import { type ArticleFolderIds, recordedMissing } from '../../drive/article-folders.server.ts'
import { routes } from '../../routes.ts'
import type { ArrivalCheckView, IssueMissingView, MissingFoldersView } from './detail-page.tsx'

/** The subfolders' addresses on Drive, for the names in a missing folder's step (`12j`). */
export function subfolderUrls(
  article: Pick<ArticleRow, 'artworksFolderId' | 'licencesFolderId'>,
): MissingFoldersView['urls'] {
  let urls: Partial<Record<SubfolderKind, string>> = {}
  if (article.artworksFolderId !== null) urls.artworks = folderUrl(article.artworksFolderId)
  if (article.licencesFolderId !== null) urls.licences = folderUrl(article.licencesFolderId)
  return urls
}

/** A batch in _Chyba_ that _Poslat žádost znovu_ would send, were its folders there. */
function isResendable(batch: BatchRow): boolean {
  return isMailError(batch) && batch.mailRefusedAt === null
}

/** An article or a group, as far as its missing folders and its Callout go (`12j`). */
export type FoldersHolder = ArticleFolderIds & { missing: MissingFolders }

/**
 * The Callout under an article's row or in a group's, or `null` while all three folders are there
 * (`12j`).
 */
export function missingView(
  issue: Issue,
  holder: FoldersHolder,
  batches: readonly BatchRow[],
  arrival: ArrivalCheckView | null,
): MissingFoldersView | null {
  /* With the issue folder in the bin, its one Callout stands for every folder in it (`12j`). */
  if (issue.missing.issue !== null) return null
  let missing = recordedMissing(holder)
  if (missing.length === 0) return null
  let foundAt = missing
    .map((kind) => holder.missing[kind])
    .filter((at): at is Temporal.Instant => at !== null)
    .reduce((first, at) => (Temporal.Instant.compare(at, first) < 0 ? at : first))
  let ofHolder = batches.filter((batch) =>
    holder.kind === 'group' ? batch.groupId === holder.id : batch.articleId === holder.id,
  )
  let hasBatchToResend = ofHolder.some(isResendable)
  /* A closed issue's replies are read by nobody (`12h`), so nothing records its consents. */
  let hasBatchAwaitingConsent = issue.closedAt === null && ofHolder.some(isAwaitingConsent)
  let ids = { id: String(holder.id), name: issue.name }
  return {
    arrivalCheck: arrival,
    /* A closed issue's detail is for reading (`12h`); its records stand as they are. */
    checkAction:
      issue.closedAt !== null
        ? null
        : holder.kind === 'group'
          ? routes.issues.checkGroupFolders.href(ids)
          : routes.issues.checkArticleFolders.href(ids),
    heading: missingFoldersHeading(missing, holder.kind),
    text: missingFoldersLines({
      foundAt,
      hasBatchAwaitingConsent,
      hasBatchToResend,
      holder: holder.kind,
      missing,
    }).join(' '),
    urls: subfolderUrls(holder),
  }
}

/** The Callout under the header while the issue's `Články` or its own folder is missing. */
export function issueMissingView(
  issue: Issue,
  arrival: ArrivalCheckView | null,
): IssueMissingView | null {
  let mark = shownIssueMark(issue)
  if (mark === null) return null
  return {
    arrivalCheck: arrival,
    checkAction:
      issue.closedAt === null ? routes.issues.checkIssueFolders.href({ name: issue.name }) : null,
    heading: issueFolderHeading(mark.kind, issue.name),
    text: issueFolderText(mark.kind, mark.at),
  }
}
