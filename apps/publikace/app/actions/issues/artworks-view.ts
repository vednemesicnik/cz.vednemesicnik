import { type ArticleFolderKind, canDiscard, canResend } from '../../domain/article-folders.ts'
import {
  type ArtworkFilter,
  type ArtworkState,
  batchState,
  batchStateDetail,
  canDiscardBatch,
  compareArtworks,
  driveFileUrl,
  isMailError,
  shownSource,
} from '../../domain/artwork.ts'
import type { Issue } from '../../domain/issue.ts'
import { recordedMissing } from '../../drive/article-folders.server.ts'
import { routes } from '../../routes.ts'
import { detailHref } from './detail-href.ts'
import type { ArtworkRowView, ArtworksView } from './detail-page.tsx'
import { articlesOf } from './page-context.ts'
import type { PageContext } from './render.tsx'

/** _Obrazová díla_ of the issue: every artwork of its live batches, filtered and in order. */
export async function artworksOf(
  context: PageContext,
  issue: Issue,
  filter: ArtworkFilter,
): Promise<ArtworksView> {
  let { articles, artworks } = articlesOf(context)
  let batches = await artworks.artworks.listByIssue(issue.id)
  let missingOf = new Map<string, ArticleFolderKind[]>([
    ...(await articles.listCreated(issue.id)).map(
      (article) => [`article:${article.id}`, recordedMissing(article)] as const,
    ),
    ...(await artworks.groups.listByIssue(issue.id)).map(
      (group) => [`group:${group.id}`, recordedMissing(group)] as const,
    ),
  ])
  let isOpen = issue.closedAt === null
  let all: (ArtworkRowView & { uploadedAt: Temporal.Instant })[] = batches.flatMap((batch) => {
    let state: ArtworkState = batchState(batch)
    let missing = missingOf.get(`${batch.holder.kind}:${batch.holder.id}`) ?? []
    let query = filter === 'all' ? '' : `?artworks=${filter}`
    let ids = { id: String(batch.id), name: issue.name }
    /* _Poslat žádost znovu_ only while the request never went; _Zahodit dávku_ also once it did,
       until the batch is approved or its consent recorded (`12u`). */
    let discardHref =
      isOpen && canDiscardBatch(batch) && canDiscard(missing)
        ? `${routes.issues.askDiscardBatch.href(ids)}${query}`
        : null
    let resendAction =
      isOpen && isMailError(batch) && canResend(missing)
        ? `${routes.issues.resendBatch.href(ids)}${query}`
        : null
    let actions =
      discardHref === null && resendAction === null
        ? null
        : { count: batch.artworks.length, discardHref, resendAction }
    return batch.artworks.map((artwork) => ({
      author: artwork.author ?? 'neuveden',
      batchActions: actions,
      driveUrl: driveFileUrl(artwork.driveFileId),
      holderName: batch.holder.name,
      id: artwork.id,
      name: artwork.originalName,
      providerEmail: batch.providerEmail,
      providerName: batch.providerName,
      source:
        artwork.source === null
          ? null
          : { href: artwork.source, shown: shownSource(artwork.source) },
      state,
      stateDetail: batchStateDetail(batch),
      uploadedAt: artwork.uploadedAt,
    }))
  })
  all.sort(compareArtworks)
  let counts: Record<ArtworkFilter, number> = {
    all: all.length,
    approved: 0,
    error: 0,
    provider: 0,
    review: 0,
  }
  for (let row of all) counts[row.state] += 1
  return {
    counts,
    filter,
    hrefOf: (value) => detailHref(issue, value),
    rows: filter === 'all' ? all : all.filter((row) => row.state === filter),
  }
}
