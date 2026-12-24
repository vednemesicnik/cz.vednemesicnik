import { redirect } from 'remix/response/redirect'

import type { Article, ReplaceFinalOutcome } from '../../data/articles.server.ts'
import { articleState } from '../../domain/article.ts'
import {
  ALL_APPROVED_TOAST,
  alreadyReplacedToast,
  NEW_FINAL_SAVED_TOAST,
  REPLACE_DIALOG_MAIL,
  REPLACE_FINAL_CONFIRM_LABEL,
  REPLACE_FINAL_DIALOG_TITLE,
  replaceDialogCancel,
  replaceDialogEarlier,
  REVISED_DIALOG_CANCEL,
  REVISED_DIALOG_MAIL,
  revisedDialogConsents,
} from '../../domain/final-version-replacement.ts'
import type { RaceToast } from '../../domain/handover.ts'
import type { Issue } from '../../domain/issue.ts'
import {
  DIALOG_CANCEL_LABEL,
  FINAL_ALREADY_CANCELLED_TOAST,
  finalDialogError,
  markFinalDialogText,
  markFinalRefusalToast,
  MARKING_FINAL_LABEL,
  signaturesLabel,
} from '../../domain/proofreading-queue.ts'
import { UNDO_LABEL } from '../../domain/review.ts'
import { now, parseStamp, stamp } from '../../domain/time.ts'
import {
  type ReplaceFinalStepOutcome,
  replaceFinalVersion,
} from '../../drive/final-version.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import type { FinalVersionDialogProps } from '../../ui/final-version-dialog/component.tsx'
import { detailHref, filterOf } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { articleOf } from './find-article.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { flashRace } from './race-toast.ts'
import { renderDetail } from './render-detail.tsx'
import { IN_THE_WAY, issuesOf, type PageContext } from './render.tsx'

/**
 * The dialog of `12r` over the detail, for the marking the row showed. The names are the
 * article's authors as they are now, whom the new clauses go to.
 */
function replaceDialogOf(
  context: PageContext,
  issue: Issue,
  article: Article,
  markedAt: Temporal.Instant,
  error: FinalVersionDialogProps['error'],
): FinalVersionDialogProps {
  let today = now()
  let filter = filterOf(context)
  let names = article.authors.map((author) => author.name)
  /* After _Upraveno po schválení_ every request was answered by a consent, so the dialog says
     where the consents stay instead of which requests stop counting (`12q`). */
  let isRevised = articleState(article) === 'revised'
  return {
    action: `${routes.issues.replaceFinalVersion.href({ id: String(article.id), name: issue.name })}?marked=${encodeURIComponent(stamp(markedAt))}${filter === 'all' ? '' : `&artworks=${filter}`}`,
    after: isRevised
      ? [revisedDialogConsents(markedAt, today), REVISED_DIALOG_CANCEL]
      : [replaceDialogEarlier(markedAt, today), replaceDialogCancel(markedAt, today)],
    cancel: { href: detailHref(issue, filter), label: DIALOG_CANCEL_LABEL },
    confirmLabel: REPLACE_FINAL_CONFIRM_LABEL,
    error,
    lead: [
      markFinalDialogText(article.name),
      isRevised ? REVISED_DIALOG_MAIL : REPLACE_DIALOG_MAIL,
    ],
    pendingLabel: MARKING_FINAL_LABEL,
    signatures: { label: signaturesLabel(names.length), names },
    title: REPLACE_FINAL_DIALOG_TITLE,
  }
}

/** Why a new version wrote nothing, for the toast; `null` for an article that is gone. */
function replaceRefusalToast(
  refusal: Exclude<ReplaceFinalOutcome, { kind: 'done' }>,
): RaceToast | null {
  switch (refusal.kind) {
    case 'replaced':
      return alreadyReplacedToast(refusal.step, now())
    case 'not-final':
      return { message: FINAL_ALREADY_CANCELLED_TOAST }
    case 'all-approved':
      return { message: ALL_APPROVED_TOAST }
    case 'closed':
      return markFinalRefusalToast({ issueName: refusal.issueName, kind: 'closed' }, now())
    case 'gone':
      return null
  }
}

/*
 * `12r`: the dialog of a new version over the detail, for the marking the row showed
 * (`?marked=`). A row that no longer offers the step answers with the reason, as the step
 * itself would.
 */
export const askReplaceFinalVersionAction = editorAction(
  routes.issues.askReplaceFinalVersion,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    let article = issue === null ? null : await articleOf(context, issue, context.params.id)
    let markedAt = parseStamp(context.url.searchParams.get('marked'))
    if (issue === null || article === null || markedAt === null) return notFound()
    let refusal = await articlesOf(context).articles.checkReplaceFinalVersion(article.id, markedAt)
    if (refusal !== null) {
      let toast = replaceRefusalToast(refusal)
      if (toast === null) return notFound()
      flashRace(context, toast)
      return redirect(detailHref(issue, filterOf(context)), 303)
    }
    return renderDetail(context, issue, {
      replacing: replaceDialogOf(context, issue, article, markedAt, null),
    })
  },
)

/*
 * `12r`, `12s`: the new PDF and clauses in place of the marking the row showed. What Drive
 * stops stays in the dialog to be tried again; what somebody changed meanwhile reloads the
 * detail with the reason. The toast's _Vrátit_ cancels the new version, while it may.
 */
export const replaceFinalVersionAction = editorAction(
  routes.issues.replaceFinalVersion,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    let article = issue === null ? null : await articleOf(context, issue, context.params.id)
    let markedAt = parseStamp(context.url.searchParams.get('marked'))
    if (issue === null || article === null || markedAt === null) return notFound()
    let editor = context.auth.identity
    let back = () => redirect(detailHref(issue, filterOf(context)), 303)
    let outcome: ReplaceFinalStepOutcome = await replaceFinalVersion(articlesOf(context).artworks, {
      by: { email: editor.email, name: editor.displayName || null },
      id: article.id,
      markedAt,
    })
    switch (outcome.kind) {
      case 'done': {
        let ids = { id: String(article.id), name: issue.name }
        flashToast(context, NEW_FINAL_SAVED_TOAST, 'neutral', {
          action: `${routes.issues.cancelFinalVersion.href(ids)}?marked=${encodeURIComponent(stamp(outcome.at))}`,
          label: UNDO_LABEL,
        })
        return back()
      }
      case 'refused': {
        let toast = replaceRefusalToast(outcome.refusal)
        if (toast === null) return notFound()
        flashRace(context, toast)
        return back()
      }
      case 'account':
      case 'doc-missing':
      case 'folder-missing':
      case 'open-suggestions':
      case 'unavailable':
        return renderDetail(context, issue, {
          replacing: replaceDialogOf(
            context,
            issue,
            article,
            markedAt,
            finalDialogError(outcome.kind, { docId: article.docId, isEditor: true }),
          ),
          status: IN_THE_WAY,
        })
    }
  },
)
