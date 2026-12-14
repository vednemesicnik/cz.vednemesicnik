import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Article } from '../../data/articles.server.ts'
import {
  APPROVAL_SEND_JOB,
  CLAUSE_JOB_LINK_LABEL,
  CLAUSE_REVIEW_LINK_LABEL,
  clauseRowTag,
  isResendable as isClauseResendable,
  resendLabel,
} from '../../domain/approvals.ts'
import {
  articleState,
  documentUrl,
  type FinalVersion,
  type ReplacedVersion,
  whoOf,
} from '../../domain/article.ts'
import { type ArtworkFilter, driveFileUrl } from '../../domain/artwork.ts'
import {
  agreedWithLine,
  REPLACED_CLAUSES_LABEL,
  replacedClauseTag,
  replacedMarkedLine,
  replacedPdfHint,
  replacedSummary,
  REVISED_CALLOUT_TITLE,
  revisedCalloutText,
} from '../../domain/final-version-replacement.ts'
import type { Issue } from '../../domain/issue.ts'
import type { JobHealth } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { signaturesLabel } from '../../domain/proofreading-queue.ts'
import { formatMoment, stamp } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import type { ClausesView, ReplacedVersionView } from './detail-page.tsx'

/**
 * The open row of an article with a final version (`12b`, `12q`): each author's clause, who
 * marked the version and when, the names the clauses carry, and _Poslat žádost znovu_ while a
 * clause is one it would send again and the issue is open.
 */
export function clausesView(
  issue: Issue,
  article: Article & { finalVersion: FinalVersion },
  replaced: readonly ReplacedVersion[],
  health: JobHealth,
  filter: ArtworkFilter,
  today: Temporal.Instant,
): ClausesView {
  let { finalVersion } = article
  let ids = { id: String(article.id), name: issue.name }
  let recipients = finalVersion.authors.filter((clause) => isClauseResendable(clause.state)).length
  let marked = encodeURIComponent(stamp(finalVersion.at))
  let revisedAt = articleState(article) === 'revised' ? finalVersion.docRevisedAt : null
  return {
    authors: finalVersion.authors.map((clause) => {
      let rowTag = clauseRowTag(clause, health, today)
      /* Under _Upraveno po schválení_ a consent names its version, not its time (`12b`). */
      let tag =
        revisedAt !== null && clause.state === 'approved'
          ? { ...rowTag, detail: agreedWithLine(finalVersion.at, today) }
          : rowTag
      return {
        email: clause.authorEmail,
        error: tag.error,
        link:
          tag.link === 'review'
            ? {
                href: `${routes.review.index.href()}#reply-clause-${clause.id}`,
                label: CLAUSE_REVIEW_LINK_LABEL,
              }
            : tag.link === 'jobs'
              ? {
                  href: routes.settings.jobs.show.href({ job: APPROVAL_SEND_JOB }),
                  label: CLAUSE_JOB_LINK_LABEL,
                }
              : null,
        name: clause.authorName,
        quote: tag.quote,
        tag: { detail: tag.detail ?? undefined, label: tag.label, tone: tag.tone },
      }
    }),
    documentUrl: documentUrl(article.docId),
    markedLine: tied`Finální verze z ${formatMoment(finalVersion.at, today)} · Označení: ${whoOf(finalVersion)}`,
    names: finalVersion.authors.map((clause) => clause.signature),
    namesLabel: signaturesLabel(finalVersion.authors.length),
    pdfUrl: driveFileUrl(finalVersion.pdfFileId),
    replaced: replaced.map((version) => replacedVersionView(version, today)),
    revised:
      revisedAt === null
        ? null
        : {
            text: revisedCalloutText(revisedAt, finalVersion.at, today),
            title: REVISED_CALLOUT_TITLE,
          },
    resend:
      issue.closedAt === null && recipients > 0
        ? {
            action: `${routes.issues.resendClauses.href(ids)}?marked=${marked}${filter === 'all' ? '' : `&artworks=${filter}`}`,
            label: resendLabel(recipients, finalVersion.authors.length),
          }
        : null,
  }
}

/** A replaced marking under the one that stands (`12s`): a record, with its own PDF. */
function replacedVersionView(
  version: ReplacedVersion,
  today: Temporal.Instant,
): ReplacedVersionView {
  return {
    authors: version.authors.map((clause) => {
      let tag = replacedClauseTag(clause, today)
      return {
        detail: tag.detail,
        email: clause.authorEmail,
        label: tag.label,
        name: clause.authorName,
        quote: tag.quote,
      }
    }),
    clausesLabel: REPLACED_CLAUSES_LABEL,
    markedLine: replacedMarkedLine(version, today),
    pdfHint: replacedPdfHint(version.at, today),
    pdfUrl: driveFileUrl(version.pdfFileId),
    summary: replacedSummary(version.at, today),
  }
}
