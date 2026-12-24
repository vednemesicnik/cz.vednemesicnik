import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { APPROVAL_SEND_JOB, APPROVAL_SEND_TIMES } from '../../domain/approvals.ts'
import { canEditAuthors, canRemoveArticle, canRenameArticle } from '../../domain/article-fixes.ts'
import {
  articleState,
  articleStateTag,
  authorsLine,
  documentUrl,
  STATE_ORDER,
} from '../../domain/article.ts'
import { articleArtworksLine, driveFileUrl, NO_ARTWORKS, totalOf } from '../../domain/artwork.ts'
import {
  isReplaceable,
  MARK_REVISED_LABEL,
  markRevisedButtonLabel,
} from '../../domain/final-version-replacement.ts'
import type { Issue } from '../../domain/issue.ts'
import { jobHealth } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import {
  absoluteUrl,
  articleLinkPath,
  artworksLinkPath,
  shareText,
  shownUrl,
  usageLine,
} from '../../domain/link.ts'
import { now, parseStamp, stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { clausesView } from './clauses-view.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import type { SettledArticle } from './detail-marks.ts'
import type { ArrivalCheckView, ArticleRowView, LinkBlockView } from './detail-page.tsx'
import { missingView } from './missing-folders-view.ts'
import { articlesOf } from './page-context.ts'
import type { PageContext } from './render.tsx'

/** The block for the link and the rows of _Články_, from what the database has (`12a`). */
export async function linkAndArticles(
  context: PageContext,
  issue: Issue,
  isChanged: boolean,
  settled: SettledArticle | null,
  justRevised: ReadonlySet<string>,
  arrival: ArrivalCheckView | null,
): Promise<{ articles: ArticleRowView[]; link: LinkBlockView | undefined }> {
  let { articles, artworks, links, origin } = articlesOf(context)
  let isOpen = issue.closedAt === null
  let today = now()
  let created = await articles.listCreated(issue.id)
  let counts = await artworks.artworks.countsByArticle(issue.id)
  let artworksLinks = await links.artworksLinksOf(issue.id)
  let batches = await artworks.artworks.listByIssue(issue.id)
  let filter = filterOf(context)
  let openId = context.url.searchParams.get('article')
  let health = jobHealth(
    await articlesOf(context).runs.latestScheduled(APPROVAL_SEND_JOB),
    today,
    APPROVAL_SEND_TIMES,
  )
  /* Only the open row shows the replaced versions, so only its are read. */
  let replaced = isRowId(openId) ? await articles.replacedVersions(openId) : []
  let rows = created.map((article) => {
    let articleCounts = counts.get(article.id) ?? NO_ARTWORKS
    let artworksLink = artworksLinks.get(article.id)
    let state = articleState(article)
    let ids = { id: String(article.id), name: issue.name }
    /* A settled row stands where its previous state put it until the next load (`12l`), and
       so does a row the detail's own check just found revised, tinted (`12q`). */
    let isSettled = settled?.id === article.id
    let isJustRevised = justRevised.has(article.id) && state === 'revised'
    let sortState =
      isSettled && settled !== null ? settled.state : isJustRevised ? 'approved' : state
    let sortAt =
      isSettled && settled !== null
        ? parseStamp(settled.at)
        : state === 'handedOver'
          ? (article.handover?.at ?? null)
          : null
    let finalVersion = article.finalVersion
    /* The tag opens the row and closes it again, through the address, so it works with no
       script and survives the redirect of _Poslat žádost znovu_; one row is open at a time. */
    let isRowOpen = finalVersion !== null && openId === article.id
    return {
      clauses:
        isRowOpen && finalVersion !== null
          ? clausesView(issue, { ...article, finalVersion }, replaced, health, filter, today)
          : null,
      isOpen: isRowOpen,
      showReplyHref:
        finalVersion !== null && state === 'review' && !isRowOpen
          ? detailHref(issue, filter, article.id)
          : null,
      stateHref:
        finalVersion === null
          ? null
          : isRowOpen
            ? detailHref(issue, filter)
            : detailHref(issue, filter, article.id),
      cancelFinalAction:
        isOpen && finalVersion !== null && finalVersion.isCancellable
          ? `${routes.issues.cancelFinalVersion.href(ids)}?marked=${encodeURIComponent(stamp(finalVersion.at))}`
          : null,
      /* `12q`: the row's one step out of _Upraveno po schválení_, the dialog of `12r`. */
      markRevised:
        isOpen && finalVersion !== null && state === 'revised'
          ? {
              accessibleLabel: markRevisedButtonLabel(article.name),
              href: `${routes.issues.askReplaceFinalVersion.href(ids)}?marked=${encodeURIComponent(stamp(finalVersion.at))}${filter === 'all' ? '' : `&artworks=${filter}`}`,
              label: MARK_REVISED_LABEL,
            }
          : null,
      replaceFinalAction:
        isOpen && finalVersion !== null && isReplaceable(finalVersion)
          ? `${routes.issues.askReplaceFinalVersion.href(ids)}?marked=${encodeURIComponent(stamp(finalVersion.at))}${filter === 'all' ? '' : `&artworks=${filter}`}`
          : null,
      cancelHandoverAction:
        isOpen && state === 'handedOver' ? routes.issues.cancelHandover.href(ids) : null,
      fixes: {
        editAuthorsHref: canEditAuthors(article, isOpen)
          ? withFilter(routes.issues.askEditAuthors.href(ids), filter)
          : null,
        removeHref: canRemoveArticle(state, totalOf(articleCounts), isOpen)
          ? withFilter(routes.issues.askRemoveArticle.href(ids), filter)
          : null,
        renameHref: canRenameArticle(article, isOpen)
          ? withFilter(routes.issues.askRenameArticle.href(ids), filter)
          : null,
      },
      handOverAction: isOpen && state === 'writing' ? routes.issues.handOver.href(ids) : null,
      isChanged: isJustRevised,
      sortAt,
      sortState,
      artworks: { count: totalOf(articleCounts), line: articleArtworksLine(articleCounts) },
      /* A closed issue's link answers `02f`, so it is not handed out (`12h`). */
      artworksUrl:
        artworksLink === undefined || !isOpen
          ? null
          : absoluteUrl(origin, artworksLinkPath(artworksLink.key)),
      authors: authorsLine(article.authors),
      documentUrl: documentUrl(article.docId),
      id: article.id,
      missing: missingView(issue, { ...article, kind: 'article' }, batches, arrival),
      name: article.name,
      pdfUrl: finalVersion === null ? null : driveFileUrl(finalVersion.pdfFileId),
      state: articleStateTag(article),
    }
  })
  /* An article with something waiting, among its artworks or a missing folder, stands with what
     waits (`12a`, `12j`); then by state, the oldest handover first among the handed over, so the
     one waiting since Monday leads them on Friday (`12k`). The sort is stable, so the rest keep
     the newest first. */
  let isWaitingRow = (row: ArticleRowView) =>
    Number(
      (row.artworks.line?.isWaiting ?? false) ||
        row.missing !== null ||
        (!row.isChanged && (row.state.tone === 'problem' || row.state.tone === 'waiting')),
    )
  rows.sort(
    (one, other) =>
      isWaitingRow(other) - isWaitingRow(one) ||
      STATE_ORDER[one.sortState] - STATE_ORDER[other.sortState] ||
      (one.sortAt !== null && other.sortAt !== null
        ? Temporal.Instant.compare(one.sortAt, other.sortAt)
        : 0),
  )

  let link = issue.completedAt === null ? null : await links.articleLinkOf(issue.id)
  if (link === null) return { articles: rows, link: undefined }
  let url = absoluteUrl(origin, articleLinkPath(link.key))
  return {
    articles: rows,
    link: {
      isChanged,
      isClosed: !isOpen,
      openHref: articleLinkPath(link.key),
      renewHref: routes.issues.askRenewLink.href({ name: issue.name }),
      shareText: shareText(issue.name, url),
      shown: shownUrl(url),
      url,
      usage: usageLine(await links.usage(link.id), today),
    },
  }
}
