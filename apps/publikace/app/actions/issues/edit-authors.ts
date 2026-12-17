import { redirect } from 'remix/response/redirect'

import type { Article } from '../../data/articles.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { APPROVAL_SEND_JOB } from '../../domain/approvals.ts'
import {
  AGREED_AUTHOR_TAG,
  agreedMeanwhileToast,
  AUTHORS_DISCONNECTED,
  AUTHORS_FOLDER_MISSING,
  AUTHORS_SAVED_TOAST,
  AUTHORS_UNAVAILABLE,
  authorsClosedToast,
  authorsMetaBinned,
  authorsSavedToast,
  canEditAuthors,
  CLAUSES_CORRECTED_TOAST,
  editAuthorsLead,
  editAuthorsNote,
  FINAL_VERSION_CANCELLED_TOAST,
  FINAL_VERSION_MEANWHILE_TOAST,
  isAgreed,
  SAVE_AUTHORS_LABEL,
  SAVE_AUTHORS_PENDING_LABEL,
} from '../../domain/article-fixes.ts'
import { type ArtworkFilter, driveFileUrl } from '../../domain/artwork.ts'
import type { FixCallout } from '../../domain/issue-fixes.ts'
import type { Issue } from '../../domain/issue.ts'
import { jobHealth } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import { checkAuthors, type FieldError } from '../../domain/public/article-form.ts'
import { clockTime, formatMoment, now, parseStamp, stamp } from '../../domain/time.ts'
import { editAuthors, type EditAuthorsFixOutcome } from '../../drive/article-fixes.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import {
  AUTHOR_EMAIL_FIELD,
  AUTHOR_NAME_FIELD,
  type AuthorCardView,
} from '../../ui/public/author-cards/component.tsx'
import type { ArticleFixView } from './article-fix-dialogs.tsx'
import { articleFixSetupOf } from './article-fix-setup.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import { editorAction } from './editor-action.ts'
import { articleOf } from './find-article.ts'
import { notFound } from './not-found.ts'
import { articlesOf, formText } from './page-context.ts'
import { renderDetail } from './render-detail.tsx'
import { flashIssueFixed, IN_THE_WAY, issuesOf, REFUSED } from './render.tsx'

/** Cards to type into, numbered in their order: before the final version, every author's. */
function editableCards(authors: readonly { email: string; name: string }[]): AuthorCardView[] {
  return authors.map((author, index) => ({
    email: author.email,
    key: index + 1,
    kind: 'editable',
    name: author.name,
    number: index + 1,
  }))
}

/**
 * The cards as the article stands: every author before the final version; after it, an agreed
 * author as text with the tag of `12b`, and every other one to type into, keyed by its position,
 * with its clause's ID in the hidden field the form carries.
 */
function storedCards(article: Article): AuthorCardView[] {
  let finalVersion = article.finalVersion
  if (finalVersion === null) return editableCards(article.authors)
  let today = now()
  return finalVersion.authors.map((clause): AuthorCardView => {
    if (isAgreed(clause.state)) {
      let at = clause.approvedAt ?? clause.replyReceivedAt
      return {
        agreed: { detail: at === null ? null : formatMoment(at, today), label: AGREED_AUTHOR_TAG },
        email: clause.authorEmail,
        key: clause.position,
        kind: 'agreed',
        name: clause.authorName,
        number: clause.position,
      }
    }
    return {
      email: clause.authorEmail,
      hidden: { name: 'clause', value: String(clause.id) },
      key: clause.position,
      kind: 'editable',
      name: clause.authorName,
      number: clause.position,
    }
  })
}

/** The dialog of `12y` over the detail, with the cards as typed or as stored. */
function authorsViewOf(
  issue: Issue,
  article: Article,
  filter: ArtworkFilter,
  cards: AuthorCardView[],
  extra: { callout?: FixCallout; errors?: readonly FieldError[] },
): ArticleFixView {
  let ids = { id: String(article.id), name: issue.name }
  let finalVersion = article.finalVersion
  let hasFinal = finalVersion !== null
  return {
    action: withFilter(routes.issues.editAuthors.href(ids), filter),
    callout: extra.callout ?? null,
    cancelHref: detailHref(issue, filter),
    cards,
    confirmLabel: SAVE_AUTHORS_LABEL,
    errors: extra.errors ?? [],
    hidden: [{ name: 'marked', value: finalVersion === null ? '' : stamp(finalVersion.at) }],
    isFinal: hasFinal,
    kind: 'authors',
    lead: editAuthorsLead(article.name, hasFinal),
    note: editAuthorsNote(hasFinal),
    pendingLabel: SAVE_AUTHORS_PENDING_LABEL,
  }
}

/** The Callout in the dialog for a refusal on Drive or of the account; `null` for any other. */
function authorsCalloutOf(outcome: EditAuthorsFixOutcome): FixCallout | null {
  switch (outcome.kind) {
    case 'folder-missing':
      return AUTHORS_FOLDER_MISSING
    case 'meta-binned':
      return authorsMetaBinned(driveFileUrl(outcome.fileId))
    case 'not-connected':
    case 'disconnected':
      return AUTHORS_DISCONNECTED
    case 'doc-missing':
    case 'unavailable':
      return AUTHORS_UNAVAILABLE
    default:
      return null
  }
}

/* `12y`: the cards of the authors as they are, before the final version or after it. */
export const askEditAuthorsAction = editorAction(routes.issues.askEditAuthors, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let article = issue === null ? null : await articleOf(context, issue, context.params.id)
  if (issue === null || article === null) return notFound()
  let filter = filterOf(context)
  if (!canEditAuthors(article, issue.closedAt === null)) {
    return redirect(detailHref(issue, filter), 303)
  }
  return renderDetail(context, issue, {
    fixing: authorsViewOf(issue, article, filter, storedCards(article), {}),
  })
})

/*
 * `12y`: the authors on Drive and in the row together, or neither, and only then the
 * welcome. The form carries the marking it showed, so a final version marked, cancelled or
 * replaced meanwhile writes nothing (`15d`).
 */
export const editAuthorsAction = editorAction(routes.issues.editAuthors, async (context) => {
  let issue = await issuesOf(context).store.findByName(context.params.name)
  let article = issue === null ? null : await articleOf(context, issue, context.params.id)
  if (issue === null || article === null) return notFound()
  let filter = filterOf(context)
  let back = () => redirect(detailHref(issue, filter), 303)
  let data = context.get(FormData) as FormData
  let names = data.getAll(AUTHOR_NAME_FIELD).map(String)
  let emails = data.getAll(AUTHOR_EMAIL_FIELD).map(String)
  let typed = names.map((name, index) => ({ email: emails[index] ?? '', name }))
  let clauseIds = data.getAll('clause').map(String).filter(isRowId)
  let marked = formText(context, 'marked')
  let markedAt = marked === '' ? null : parseStamp(marked)
  if (marked !== '' && markedAt === null) return notFound()
  /* After the final version: the stored cards with what was typed into the editable ones. */
  let typedFinalCards = () =>
    storedCards(article).map((card) => {
      let index = card.kind === 'editable' ? clauseIds.indexOf(card.hidden?.value ?? '') : -1
      let entered = index === -1 ? undefined : typed[index]
      return entered === undefined ? card : { ...card, ...entered }
    })
  let dialog = (
    cards: AuthorCardView[],
    extra: { callout?: FixCallout; errors?: readonly FieldError[] },
    status: number,
  ) =>
    renderDetail(context, issue, {
      fixing: authorsViewOf(issue, article, filter, cards, extra),
      status,
    })

  let outcome: EditAuthorsFixOutcome
  let finalVersion = article.finalVersion
  if (markedAt === null) {
    /* Without the runtime, _Přidat autora_ and _Odebrat_ come here and draw the cards again. */
    let intent = formText(context, 'intent')
    let removed = /^remove-(\d+)$/.exec(intent)
    if (intent === 'add-author' || removed !== null) {
      let kept =
        removed === null ? typed : typed.filter((_, index) => index + 1 !== Number(removed[1]))
      let next = intent === 'add-author' ? [...kept, { email: '', name: '' }] : kept
      return dialog(editableCards(next), {}, 200)
    }
    let check = checkAuthors(typed)
    if (check.errors.length > 0) {
      return dialog(editableCards(check.authors), { errors: check.errors }, REFUSED)
    }
    outcome = await editAuthors(articleFixSetupOf(context), {
      authors: check.authors,
      id: article.id,
      markedAt: null,
    })
  } else {
    let corrections = clauseIds.map((clauseId, index) => ({
      clauseId,
      email: typed[index]?.email ?? '',
      name: typed[index]?.name ?? '',
    }))
    /* The marking the form showed is still the one: the cards are checked against it. A
       change meanwhile is answered by the step itself, which writes nothing. */
    if (finalVersion !== null && finalVersion.at.equals(markedAt)) {
      let byId = new Map(finalVersion.authors.map((clause) => [clause.id, clause]))
      let check = checkAuthors(typed, {
        fixed: finalVersion.authors
          .filter((clause) => isAgreed(clause.state))
          .map((clause) => ({ email: clause.authorEmail, number: clause.position })),
        keepsEmptyCards: true,
        numbers: clauseIds.map((id) => byId.get(id)?.position ?? 0),
      })
      if (check.errors.length > 0) {
        return dialog(typedFinalCards(), { errors: check.errors }, REFUSED)
      }
    }
    outcome = await editAuthors(articleFixSetupOf(context), {
      corrections,
      id: article.id,
      markedAt,
    })
  }

  let callout = authorsCalloutOf(outcome)
  if (callout !== null) {
    let cards = markedAt === null ? editableCards(typed) : typedFinalCards()
    return dialog(cards, { callout }, IN_THE_WAY)
  }
  switch (outcome.kind) {
    case 'saved': {
      let toast = authorsSavedToast(outcome.sent, outcome.failed)
      flashToast(
        context,
        toast.message,
        toast.isError ? 'error' : 'neutral',
        undefined,
        toast.detail,
      )
      flashIssueFixed(context, { focus: 'articles', issueId: issue.id })
      return back()
    }
    case 'corrected': {
      if (outcome.count === 0) {
        flashToast(context, AUTHORS_SAVED_TOAST)
      } else {
        let health = jobHealth(
          await articlesOf(context).runs.latestScheduled(APPROVAL_SEND_JOB),
          now(),
        )
        let detail =
          health.kind === 'running' && health.next !== null
            ? `Další běh kolem ${clockTime(health.next)}`
            : undefined
        flashToast(context, CLAUSES_CORRECTED_TOAST, 'neutral', undefined, detail)
      }
      flashIssueFixed(context, { focus: 'articles', issueId: issue.id })
      return back()
    }
    case 'agreed': {
      let toast = agreedMeanwhileToast(outcome.name, outcome.agreedAt, now())
      flashToast(context, toast.message, 'neutral', undefined, toast.detail)
      return back()
    }
    case 'final-version':
      flashToast(context, FINAL_VERSION_MEANWHILE_TOAST)
      return back()
    case 'cancelled':
      flashToast(context, FINAL_VERSION_CANCELLED_TOAST)
      return back()
    case 'closed':
      flashToast(context, authorsClosedToast(outcome.issueName))
      return back()
    default:
      return notFound()
  }
})
