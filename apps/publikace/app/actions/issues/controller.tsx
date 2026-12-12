import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'

import type { SignedInUntilCookie } from '../../auth/session.server.ts'
import type { Article, HandoverOutcome, ReplaceFinalOutcome } from '../../data/articles.server.ts'
import type { GroupRow } from '../../data/artwork-groups.server.ts'
import type { ListedBatch } from '../../data/artworks.server.ts'
import { isFormKey, newKey } from '../../data/key.server.ts'
import { isRowId } from '../../data/row-id.server.ts'
import {
  APPROVAL_SEND_JOB,
  RESEND_NOTHING_TOAST,
  resendClosedToast,
  resentClausesToast,
} from '../../domain/approvals.ts'
import {
  AGREED_AUTHOR_TAG,
  agreedMeanwhileToast,
  ARTICLE_REMOVED_TOAST,
  ARTICLE_RENAMED_MEANWHILE_TOAST,
  ARTICLE_RENAMED_TOAST,
  articleForeignFilesCallout,
  articleRenameClosedToast,
  AUTHORS_DISCONNECTED,
  AUTHORS_FOLDER_MISSING,
  AUTHORS_SAVED_TOAST,
  AUTHORS_UNAVAILABLE,
  authorsClosedToast,
  authorsMetaBinned,
  authorsSavedToast,
  canEditAuthors,
  canRemoveArticle,
  canRenameArticle,
  CLAUSES_CORRECTED_TOAST,
  editAuthorsLead,
  editAuthorsNote,
  FINAL_VERSION_CANCELLED_TOAST,
  FINAL_VERSION_MEANWHILE_TOAST,
  isAgreed,
  movedArticleFolderCallout,
  REMOVE_ARTICLE_ARTWORKS_TOAST,
  REMOVE_ARTICLE_DISCONNECTED,
  REMOVE_ARTICLE_UNAVAILABLE,
  removeArticleClosedToast,
  removeArticleDialogText,
  removeArticleTakenToast,
  RENAME_ARTICLE_DISCONNECTED,
  RENAME_ARTICLE_DOC_MISSING,
  RENAME_ARTICLE_FOLDER_MISSING,
  RENAME_ARTICLE_UNAVAILABLE,
  renameArticleMetaBinned,
  renameTooLateToast,
  SAVE_AUTHORS_LABEL,
  SAVE_AUTHORS_PENDING_LABEL,
} from '../../domain/article-fixes.ts'
import {
  CHECK_UNAVAILABLE_TOAST,
  checkedToast,
  missingFoldersHeading,
  RESEND_FOLDER_GONE_TOAST,
} from '../../domain/article-folders.ts'
import { articleState } from '../../domain/article.ts'
import { GROUP_CREATED_TOAST } from '../../domain/artwork-group.ts'
import {
  type ArtworkFilter,
  canDiscardBatch,
  DISCARD_APPROVED_TOAST,
  DISCARD_VERIFIED_TOAST,
  discardedToast,
  driveFileUrl,
  isRequestSent,
  NO_ARTWORKS,
  RESEND_DAILY_CAP_TOAST,
  RESEND_DISCONNECTED_TOAST,
  RESEND_PDF_GONE_TOAST,
  RESEND_REFUSED_TOAST,
  RESEND_UNAVAILABLE_TOAST,
  resentToast,
  totalOf,
} from '../../domain/artwork.ts'
import {
  ALL_APPROVED_TOAST,
  alreadyReplacedToast,
  NEW_FINAL_SAVED_TOAST,
  REPLACE_DIALOG_MAIL,
  REPLACE_FINAL_CONFIRM_LABEL,
  REPLACE_FINAL_DIALOG_TITLE,
  replaceDialogCancel,
  replaceDialogEarlier,
  restoredToast,
  REVISED_DIALOG_CANCEL,
  REVISED_DIALOG_MAIL,
  revisedDialogConsents,
  revisedRestoredToast,
} from '../../domain/final-version-replacement.ts'
import {
  canEditGroup,
  canRemoveGroup,
  editGroupClosedToast,
  GROUP_CHANGED_MEANWHILE_TOAST,
  GROUP_NOTE_SAVED_TOAST,
  GROUP_REMOVED_MEANWHILE_TOAST,
  GROUP_REMOVED_TOAST,
  GROUP_RENAMED_TOAST,
  groupForeignFilesCallout,
  movedGroupFolderCallout,
  REMOVE_GROUP_ARTWORKS_TOAST,
  REMOVE_GROUP_DISCONNECTED,
  REMOVE_GROUP_UNAVAILABLE,
  removeGroupClosedToast,
  removeGroupDialogText,
  removeGroupTitle,
  RENAME_GROUP_DISCONNECTED,
  RENAME_GROUP_FOLDER_MISSING,
  RENAME_GROUP_UNAVAILABLE,
  renameGroupMetaBinned,
} from '../../domain/group-fixes.ts'
import {
  ALREADY_CANCELLED_TOAST,
  alreadyHandedOverToast,
  alreadyProofreadingToast,
  CANCEL_FAILED_TOAST,
  cancelTooLateToast,
  closedCancelToast,
  closedHandOverToast,
  HAND_OVER_FAILED_TOAST,
  HANDED_OVER_TOAST,
  HANDOVER_CANCELLED_TOAST,
  type RaceToast,
} from '../../domain/handover.ts'
import type { FixCallout } from '../../domain/issue-fixes.ts'
import { folderUrl, type Issue, type IssueFilter, issueState } from '../../domain/issue.ts'
import { jobHealth } from '../../domain/job-run.ts'
import {
  GROUP_LINK_GROUP_REMOVED_TOAST,
  GROUP_LINK_RENEWED_TOAST,
  groupLinkChangedMeanwhileToast,
  renewGroupLinkTitle,
  renewLinkClosedToast,
} from '../../domain/link.ts'
import {
  CANCEL_FINAL_FAILED_TOAST,
  cancelFinalRefusalToast,
  DIALOG_CANCEL_LABEL,
  FINAL_ALREADY_CANCELLED_TOAST,
  FINAL_CANCELLED_TOAST,
  finalDialogError,
  markFinalDialogText,
  markFinalRefusalToast,
  MARKING_FINAL_LABEL,
  signaturesLabel,
} from '../../domain/proofreading-queue.ts'
import {
  checkArticleName,
  checkAuthors,
  type FieldError,
} from '../../domain/public/article-form.ts'
import { UNDO_LABEL } from '../../domain/review.ts'
import { clockTime, formatMoment, now, parseStamp, stamp } from '../../domain/time.ts'
import {
  type ArticleFixSetup,
  editAuthors,
  type EditAuthorsFixOutcome,
  removeArticle,
  renameArticle,
} from '../../drive/article-fixes.server.ts'
import { checkArticleFolders, recordedMissing } from '../../drive/article-folders.server.ts'
import { discardBatch, holderOf, resendBatch } from '../../drive/artworks-setup.server.ts'
import {
  cancelFinalVersion,
  type ReplaceFinalStepOutcome,
  replaceFinalVersion,
} from '../../drive/final-version.server.ts'
import { editGroup, type GroupFixSetup, removeGroup } from '../../drive/group-fixes.server.ts'
import { createGroup, groupSetupOf } from '../../drive/group-setup.server.ts'
import { type Person, requireEditor } from '../../middleware/auth.server.ts'
import { DriveAccount } from '../../middleware/drive-account.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import type { FinalVersionDialogProps } from '../../ui/final-version-dialog/component.tsx'
import {
  AUTHOR_EMAIL_FIELD,
  AUTHOR_NAME_FIELD,
  type AuthorCardView,
} from '../../ui/public/author-cards/component.tsx'
import type { ArticleFixView } from './article-fix-dialogs.tsx'
import { answeredFrom, askedFrom } from './asked-from.ts'
import { checkDocRevisionsAction } from './check-doc-revisions.ts'
import { checkIssueFoldersAction } from './check-issue-folders.ts'
import { checkMarkedFoldersAction } from './check-marked-folders.ts'
import { askCloseIssueAction, closeIssueAction } from './close-issue.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import { flashGroupChanged, flashSettled } from './detail-marks.ts'
import type { DiscardView } from './detail-page.tsx'
import { finishIssueAction } from './finish-issue.ts'
import { foreignFilesOf } from './foreign-files.ts'
import type { GroupFixView, NewGroupDialogView } from './group-fix-dialogs.tsx'
import { type ReturnTo, stepBackHref } from './issue-parts.tsx'
import { subfolderUrls } from './missing-folders-view.ts'
import { createIssueAction, newIssueAction } from './new-issue.ts'
import { notFound } from './not-found.ts'
import { articlesOf, formText } from './page-context.ts'
import { askRemoveIssueAction, removeIssueAction } from './remove-issue.ts'
import { askRenameIssueAction, renameIssueAction } from './rename-issue.ts'
import { renderDetail } from './render-detail.tsx'
import {
  flashIssueFixed,
  IN_THE_WAY,
  issuesOf,
  type PageContext,
  REFUSED,
  renderOverview,
} from './render.tsx'
import { askRenewLinkAction, renewLinkAction } from './renew-link.ts'
import { askReopenIssueAction, reopenIssueAction } from './reopen-issue.ts'
import { showIssueAction } from './show-issue.ts'
import { flashTokenFailure } from './token-failure-toast.ts'

/** A created article of this issue, or `null`: an ID from another issue answers as unknown. */
async function articleOf(context: PageContext, issue: Issue, id: string): Promise<Article | null> {
  if (!isRowId(id)) return null
  let created = await articlesOf(context).articles.listCreated(issue.id)
  return created.find((each) => each.id === id) ?? null
}

/** A committed group of this issue that is not removed, by the ID in the address. */
async function groupOf(context: PageContext, issue: Issue, id: string): Promise<GroupRow | null> {
  if (!isRowId(id)) return null
  let group = await articlesOf(context).artworks.groups.findById(id)
  if (group === null || group.issueId !== issue.id || group.createdAt === null) return null
  return group.removedAt === null ? group : null
}

/** Whether the group in the address was this issue's and is removed now (`12f`). */
async function isRemovedGroup(context: PageContext, issue: Issue, id: string): Promise<boolean> {
  if (!isRowId(id)) return false
  let group = await articlesOf(context).artworks.groups.findById(id)
  return group?.issueId === issue.id && group.removedAt !== null
}

/** What the fixes of a group need: the group store, the article store for its folder marks, Drive. */
function groupFixSetupOf(context: PageContext): GroupFixSetup {
  let { articles, artworks, setup } = articlesOf(context)
  return {
    articles,
    files: issuesOf(context).setup.files,
    folders: setup.folders,
    groups: artworks.groups,
    issues: setup.issues,
    now: setup.now,
    token: setup.token,
  }
}

/** The dialog of `12f` over the detail, with the fields as typed and what it showed. */
function editGroupViewOf(
  issue: Issue,
  group: GroupRow,
  filter: ArtworkFilter,
  extra: {
    callout?: FixCallout
    errors?: { name: string | null; note: string | null }
    shown?: { name: string; note: string }
    values?: { name: string; note: string }
  },
): GroupFixView {
  let ids = { id: String(group.id), name: issue.name }
  let shown = extra.shown ?? { name: group.name, note: group.note }
  return {
    action: withFilter(routes.issues.editGroup.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    currentName: group.name,
    errors: extra.errors ?? { name: null, note: null },
    kind: 'edit',
    shownName: shown.name,
    shownNote: shown.note,
    values: extra.values ?? { name: group.name, note: group.note },
    ...(extra.callout === undefined ? {} : { callout: extra.callout }),
  }
}

/** The removal dialog of `12f` over the detail, with what it says about the discarded batches. */
async function removeGroupViewOf(
  context: PageContext,
  issue: Issue,
  group: GroupRow,
  callout?: FixCallout,
): Promise<GroupFixView> {
  let filter = filterOf(context)
  let ids = { id: String(group.id), name: issue.name }
  let discarded = await articlesOf(context).artworks.artworks.discardedOf({
    articleId: null,
    groupId: group.id,
  })
  return {
    action: withFilter(routes.issues.removeGroup.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    kind: 'remove',
    paragraphs: removeGroupDialogText(discarded),
    title: removeGroupTitle(group.name),
    ...(callout === undefined ? {} : { callout }),
  }
}

/** `02g` over the detail, with the key of the link it shows, which the answer checks. */
function renewGroupLinkViewOf(
  context: PageContext,
  issue: Issue,
  group: GroupRow,
  shownKey: string,
): GroupFixView {
  let filter = filterOf(context)
  let ids = { id: String(group.id), name: issue.name }
  return {
    action: withFilter(routes.issues.renewGroupLink.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    kind: 'renew',
    shownKey,
    title: renewGroupLinkTitle(group.name),
  }
}

/** What the fixes of an article need: the article's setup and the issue's files on Drive. */
function articleFixSetupOf(context: PageContext): ArticleFixSetup {
  return { ...articlesOf(context).setup, files: issuesOf(context).setup.files }
}

/** The dialog of `12x` over the detail, with the name in the field and the one it showed. */
function renameViewOf(
  issue: Issue,
  article: Article,
  filter: ArtworkFilter,
  extra: { callout?: FixCallout; fieldError?: string; name: string; shownName?: string },
): ArticleFixView {
  let ids = { id: String(article.id), name: issue.name }
  return {
    action: withFilter(routes.issues.renameArticle.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    kind: 'rename',
    shownName: extra.shownName ?? article.name,
    ...(extra.callout === undefined ? {} : { callout: extra.callout }),
    ...(extra.fieldError === undefined ? {} : { fieldError: extra.fieldError }),
    name: extra.name,
  }
}

/** The dialog of `12z` over the detail, with what it says about the discarded batches. */
async function removeViewOf(
  context: PageContext,
  issue: Issue,
  article: Article,
  callout?: FixCallout,
): Promise<ArticleFixView> {
  let filter = filterOf(context)
  let ids = { id: String(article.id), name: issue.name }
  let discarded = await articlesOf(context).artworks.artworks.discardedOf({ articleId: article.id })
  let state: 'handedOver' | 'writing' =
    articleState(article) === 'handedOver' ? 'handedOver' : 'writing'
  return {
    action: withFilter(routes.issues.removeArticle.href(ids), filter),
    cancelHref: detailHref(issue, filter),
    kind: 'remove',
    paragraphs: removeArticleDialogText(
      article.name,
      state,
      article.missing.article !== null,
      discarded,
    ),
    ...(callout === undefined ? {} : { callout }),
  }
}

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

/** What somebody else did meanwhile, as `12l` says it: nothing changed, so no _Vrátit_. */
function flashRace(
  context: { get(key: typeof Session): Session | undefined },
  toast: RaceToast,
): void {
  flashToast(context, toast.message, 'neutral', undefined, toast.detail)
}

/** The undo's stamp from the address, or `null` for a step that is not one. */
function undoOf(context: PageContext): Temporal.Instant | null {
  return parseStamp(context.url.searchParams.get('undo'))
}

/** The question _Zahodit dávku_ over the detail, keeping the artworks' filter (`12o`). */
function discardingView(context: PageContext, issue: Issue, batch: ListedBatch): DiscardView {
  let filter = filterOf(context)
  return {
    action: `${routes.issues.discardBatch.href({ id: String(batch.id), name: issue.name })}${filter === 'all' ? '' : `?artworks=${filter}`}`,
    cancelHref: detailHref(issue, filter),
    count: batch.artworks.length,
    email: batch.providerEmail,
    holder: { kind: batch.holder.kind, name: batch.holder.name },
    isRequestSent: isRequestSent(batch),
  }
}

/** A live batch of this issue, or `null`: an ID from another issue answers as unknown. */
async function batchOf(context: PageContext, issue: Issue, id: string) {
  if (!isRowId(id)) return null
  let batches = await articlesOf(context).artworks.artworks.listByIssue(issue.id)
  return batches.find((batch) => batch.id === id) ?? null
}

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

/**
 * The dialog _Nová skupina obrazových děl_ with what it was sent (`12e`), over the page it was
 * asked from: the detail, or the overview and its filter from a row's „⋯“ (`11a`).
 */
function newGroupDialog(
  issue: Issue,
  from: { filter: IssueFilter; returnTo: ReturnTo },
  state: Omit<NewGroupDialogView, 'action' | 'cancelHref' | 'from'>,
): NewGroupDialogView {
  return {
    ...state,
    action: routes.issues.createGroup.href({ name: issue.name }),
    cancelHref: stepBackHref(issue, from.returnTo, from.filter),
    from,
  }
}

/** The dialog over the page it was asked from; a refused answer with its status. */
function renderNewGroup(
  context: PageContext & { auth: { identity: Person } },
  issue: Issue,
  group: NewGroupDialogView,
  status?: number,
): Promise<Response> {
  return group.from.returnTo === 'overview'
    ? renderOverview(
        context,
        context.auth.identity,
        group.from.filter,
        { group, kind: 'new-group' },
        status === undefined ? undefined : { status },
      )
    : renderDetail(context, issue, { newGroup: group, status })
}

/** `/issues/…`: the dialog _Nové vydání_ (`11d`), the detail (`12a`, `12c`, `12i`), finishing. */
export default function createIssuesController(signedInUntil: SignedInUntilCookie) {
  return createController(routes.issues, {
    middleware: [requireEditor(signedInUntil)],
    actions: {
      new: newIssueAction,
      create: createIssueAction,
      show: showIssueAction,
      checkDocRevisions: checkDocRevisionsAction,
      checkMarkedFolders: checkMarkedFoldersAction,

      /* `12j`: every folder of the article asked again, then back to the detail with what came
         of it. */
      async checkArticleFolders(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        if (issue === null) return notFound()
        let { articles, artworks } = articlesOf(context)
        let articleId = context.params.id
        let article = isRowId(articleId)
          ? ((await articles.listCreated(issue.id)).find((each) => each.id === articleId) ?? null)
          : null
        if (article === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)

        let token = await artworks.token()
        if (!token.ok) {
          flashTokenFailure(context, token, context.get(DriveAccount).expectedEmail)
          return back()
        }
        let checked = recordedMissing(article)
        let check = await checkArticleFolders(
          { articles, folders: artworks.folders(token.accessToken), now },
          { ...article, kind: 'article' },
        )
        if (check === 'unavailable') {
          flashToast(context, CHECK_UNAVAILABLE_TOAST, 'error')
          return back()
        }
        let toast = checkedToast(checked, check.missing)
        flashToast(context, toast.text, toast.tone === 'error' ? 'error' : undefined)
        return back()
      },

      /* `12j`: every folder of the group asked again, then back to the detail with what came of
         it, as under an article. */
      async checkGroupFolders(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        if (issue === null) return notFound()
        let { articles, artworks } = articlesOf(context)
        let groupId = context.params.id
        let group = isRowId(groupId)
          ? ((await artworks.groups.listByIssue(issue.id)).find((each) => each.id === groupId) ??
            null)
          : null
        if (group === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)

        let token = await artworks.token()
        if (!token.ok) {
          flashTokenFailure(context, token, context.get(DriveAccount).expectedEmail)
          return back()
        }
        let checked = recordedMissing(group)
        let check = await checkArticleFolders(
          { articles, folders: artworks.folders(token.accessToken), groups: artworks.groups, now },
          { ...group, kind: 'group' },
        )
        if (check === 'unavailable') {
          flashToast(context, CHECK_UNAVAILABLE_TOAST, 'error')
          return back()
        }
        let toast = checkedToast(checked, check.missing)
        flashToast(context, toast.text, toast.tone === 'error' ? 'error' : undefined)
        return back()
      },

      checkIssueFolders: checkIssueFoldersAction,
      askClose: askCloseIssueAction,
      close: closeIssueAction,
      askReopen: askReopenIssueAction,
      reopen: reopenIssueAction,
      askRename: askRenameIssueAction,
      rename: renameIssueAction,
      askRemove: askRemoveIssueAction,
      remove: removeIssueAction,

      async newGroup(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        if (issue === null || issueState(issue) !== 'active') return notFound()
        return renderNewGroup(
          context,
          issue,
          newGroupDialog(issue, askedFrom(context), {
            errors: { name: null, note: null },
            formKey: newKey(),
            refusal: null,
            values: { name: '', note: '' },
          }),
        )
      },

      async createGroup(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        if (issue === null || issueState(issue) !== 'active') return notFound()
        let editor = context.auth.identity
        let values = { name: formText(context, 'name'), note: formText(context, 'note') }
        let typedKey = formText(context, 'formKey')
        let formKey = isFormKey(typedKey) ? typedKey : newKey()
        let from = answeredFrom(context)
        let again = (
          errors: NewGroupDialogView['errors'],
          refusal: NewGroupDialogView['refusal'],
          status: number,
        ) =>
          renderNewGroup(
            context,
            issue,
            newGroupDialog(issue, from, { errors, formKey, refusal, values }),
            status,
          )

        let { artworks, setup } = articlesOf(context)
        let outcome = await createGroup(groupSetupOf(setup, artworks), {
          ...values,
          formKey,
          issueId: issue.id,
          startedBy: { email: editor.email, name: editor.displayName },
        })
        switch (outcome.kind) {
          case 'created':
            flashToast(context, GROUP_CREATED_TOAST)
            flashGroupChanged(context.get(Session), outcome.group.id)
            return redirect(routes.issues.show.href({ name: issue.name }), 303)
          case 'invalid':
            return again(outcome.errors, null, REFUSED)
          case 'not-active':
            return notFound()
          case 'unavailable':
          case 'disconnected':
          case 'not-connected':
            return again({ name: null, note: null }, outcome.kind, IN_THE_WAY)
        }
      },

      askRenewLink: askRenewLinkAction,

      /*
       * `12q`: _Zrušit finální verzi_ from the row's „⋯“, of the marking the row showed
       * (`?marked=`), while no run of the job has taken a clause. Without a _Vrátit_, as in the
       * queue: marking again goes through the dialog (`15g`).
       */
      async cancelFinalVersion(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        let markedAt = parseStamp(context.url.searchParams.get('marked'))
        if (issue === null || article === null || markedAt === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)
        let outcome = await cancelFinalVersion(articlesOf(context).artworks, {
          id: article.id,
          markedAt,
        })
        if (outcome.kind === 'done') {
          /* A new version gives way to the one it replaced, not to the proofreading (`12s`); one
             every author agreed to comes back with its consents (`12q`). */
          let restored = outcome.restored
          let after = restored === null ? null : await articleOf(context, issue, context.params.id)
          flashToast(
            context,
            restored === null
              ? FINAL_CANCELLED_TOAST
              : after !== null && articleState(after) === 'revised'
                ? revisedRestoredToast(restored, now())
                : restoredToast(restored, now()),
          )
          return back()
        }
        if (outcome.kind === 'unavailable') {
          flashToast(context, CANCEL_FINAL_FAILED_TOAST, 'error')
          return back()
        }
        if (outcome.refusal.kind === 'gone') return notFound()
        flashRace(context, cancelFinalRefusalToast(outcome.refusal, now()))
        return back()
      },

      /*
       * `12r`: the dialog of a new version over the detail, for the marking the row showed
       * (`?marked=`). A row that no longer offers the step answers with the reason, as the step
       * itself would.
       */
      async askReplaceFinalVersion(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        let markedAt = parseStamp(context.url.searchParams.get('marked'))
        if (issue === null || article === null || markedAt === null) return notFound()
        let refusal = await articlesOf(context).articles.checkReplaceFinalVersion(
          article.id,
          markedAt,
        )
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

      /*
       * `12r`, `12s`: the new PDF and clauses in place of the marking the row showed. What Drive
       * stops stays in the dialog to be tried again; what somebody changed meanwhile reloads the
       * detail with the reason. The toast's _Vrátit_ cancels the new version, while it may.
       */
      async replaceFinalVersion(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        let markedAt = parseStamp(context.url.searchParams.get('marked'))
        if (issue === null || article === null || markedAt === null) return notFound()
        let editor = context.auth.identity
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)
        let outcome: ReplaceFinalStepOutcome = await replaceFinalVersion(
          articlesOf(context).artworks,
          {
            by: { email: editor.email, name: editor.displayName || null },
            id: article.id,
            markedAt,
          },
        )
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
          case 'unavailable':
            return renderDetail(context, issue, {
              replacing: replaceDialogOf(
                context,
                issue,
                article,
                markedAt,
                finalDialogError(outcome.kind, true),
              ),
              status: IN_THE_WAY,
            })
        }
      },

      async resendClauses(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        let markedAt = parseStamp(context.url.searchParams.get('marked'))
        if (issue === null || article === null || markedAt === null) return notFound()
        let outcome = await articlesOf(context).articles.resendClauses(article.id, markedAt)
        if (outcome.kind === 'gone') return notFound()
        if (outcome.kind === 'done') flashToast(context, resentClausesToast(outcome.count))
        else if (outcome.kind === 'closed')
          flashToast(context, resendClosedToast(outcome.issueName))
        else flashToast(context, RESEND_NOTHING_TOAST)
        return redirect(detailHref(issue, filterOf(context), article.id), 303)
      },

      /* `12x`: the dialog with the name in the field, while the article can be renamed. */
      async askRenameArticle(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        if (issue === null || article === null) return notFound()
        let filter = filterOf(context)
        if (!canRenameArticle(article, issue.closedAt === null)) {
          return redirect(detailHref(issue, filter), 303)
        }
        return renderDetail(context, issue, {
          fixing: renameViewOf(issue, article, filter, { name: article.name }),
        })
      },

      /*
       * `12x`: Drive and the row together, or neither. A refusal the editor can mend stays in the
       * dialog with the name as typed; what changed meanwhile reloads the detail with the reason.
       */
      async renameArticle(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        if (issue === null || article === null) return notFound()
        let filter = filterOf(context)
        let back = () => redirect(detailHref(issue, filter), 303)
        let typed = formText(context, 'name')
        let shownName = formText(context, 'shownName')
        let dialog = (extra: { callout?: FixCallout; fieldError?: string }, status: number) =>
          renderDetail(context, issue, {
            fixing: renameViewOf(issue, article, filter, { ...extra, name: typed, shownName }),
            status,
          })
        let checked = checkArticleName(typed)
        if (!checked.ok) return dialog({ fieldError: checked.error.message }, REFUSED)

        let outcome = await renameArticle(articleFixSetupOf(context), {
          id: article.id,
          name: checked.name,
          shownName,
        })
        switch (outcome.kind) {
          case 'renamed':
            flashToast(context, ARTICLE_RENAMED_TOAST)
            flashIssueFixed(context, { focus: 'articles', issueId: issue.id })
            return back()
          case 'unchanged':
            return back()
          case 'renamed-meanwhile':
            flashToast(context, ARTICLE_RENAMED_MEANWHILE_TOAST)
            return back()
          case 'final-version': {
            let toast = renameTooLateToast(outcome.step, now())
            flashToast(context, toast.message, 'neutral', undefined, toast.detail)
            return back()
          }
          case 'closed':
            flashToast(context, articleRenameClosedToast(outcome.issueName))
            return back()
          case 'gone':
            return notFound()
          case 'folder-missing':
            return dialog({ callout: RENAME_ARTICLE_FOLDER_MISSING }, IN_THE_WAY)
          case 'doc-missing':
            return dialog({ callout: RENAME_ARTICLE_DOC_MISSING }, IN_THE_WAY)
          case 'meta-binned':
            return dialog(
              { callout: renameArticleMetaBinned(driveFileUrl(outcome.fileId)) },
              IN_THE_WAY,
            )
          case 'not-connected':
          case 'disconnected':
            return dialog({ callout: RENAME_ARTICLE_DISCONNECTED }, IN_THE_WAY)
          case 'unavailable':
            return dialog({ callout: RENAME_ARTICLE_UNAVAILABLE }, IN_THE_WAY)
        }
      },

      /* `12f`: the dialog with the name and the note in the fields, in an open issue. */
      async askEditGroup(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let group = issue === null ? null : await groupOf(context, issue, context.params.id)
        if (issue === null || group === null) return notFound()
        let filter = filterOf(context)
        if (!canEditGroup(issue.closedAt === null)) return redirect(detailHref(issue, filter), 303)
        return renderDetail(context, issue, {
          groupFixing: editGroupViewOf(issue, group, filter, {}),
        })
      },

      /*
       * `12f`: a note alone in the row; a rename on Drive and in the row together, or neither. A
       * refusal the editor can mend stays in the dialog with the fields as typed; what changed
       * meanwhile reloads the detail with the reason, before any message of a field.
       */
      async editGroup(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        if (issue === null) return notFound()
        let filter = filterOf(context)
        let back = () => redirect(detailHref(issue, filter), 303)
        let group = await groupOf(context, issue, context.params.id)
        if (group === null) {
          if (!(await isRemovedGroup(context, issue, context.params.id))) return notFound()
          flashToast(context, GROUP_REMOVED_MEANWHILE_TOAST)
          return back()
        }
        let values = { name: formText(context, 'name'), note: formText(context, 'note') }
        let shown = { name: formText(context, 'shownName'), note: formText(context, 'shownNote') }
        let dialog = (extra: Parameters<typeof editGroupViewOf>[3], status: number) =>
          renderDetail(context, issue, {
            groupFixing: editGroupViewOf(issue, group, filter, { ...extra, shown, values }),
            status,
          })

        let outcome = await editGroup(groupFixSetupOf(context), {
          id: group.id,
          ...values,
          shownName: shown.name,
          shownNote: shown.note,
        })
        switch (outcome.kind) {
          case 'saved':
            flashToast(context, outcome.isRenamed ? GROUP_RENAMED_TOAST : GROUP_NOTE_SAVED_TOAST)
            flashGroupChanged(context.get(Session), group.id)
            flashIssueFixed(context, { focus: 'groups', issueId: issue.id })
            return back()
          case 'unchanged':
            return back()
          case 'invalid':
            return dialog({ errors: outcome.errors }, REFUSED)
          case 'changed-meanwhile':
            flashToast(context, GROUP_CHANGED_MEANWHILE_TOAST)
            return back()
          case 'closed':
            flashToast(context, editGroupClosedToast(outcome.issueName))
            return back()
          case 'gone':
            if (!(await isRemovedGroup(context, issue, context.params.id))) return notFound()
            flashToast(context, GROUP_REMOVED_MEANWHILE_TOAST)
            return back()
          case 'folder-missing':
            return dialog({ callout: RENAME_GROUP_FOLDER_MISSING }, IN_THE_WAY)
          case 'meta-binned':
            return dialog(
              { callout: renameGroupMetaBinned(driveFileUrl(outcome.fileId)) },
              IN_THE_WAY,
            )
          case 'not-connected':
          case 'disconnected':
            return dialog({ callout: RENAME_GROUP_DISCONNECTED }, IN_THE_WAY)
          case 'unavailable':
            return dialog({ callout: RENAME_GROUP_UNAVAILABLE }, IN_THE_WAY)
        }
      },

      /* `12f`: the dialog, while the group can be removed. */
      async askRemoveGroup(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let group = issue === null ? null : await groupOf(context, issue, context.params.id)
        if (issue === null || group === null) return notFound()
        let listed = (await articlesOf(context).artworks.groups.listByIssue(issue.id)).find(
          (each) => each.id === group.id,
        )
        if (!canRemoveGroup(listed?.artworks ?? 0, issue.closedAt === null)) {
          return redirect(detailHref(issue, filterOf(context)), 303)
        }
        return renderDetail(context, issue, {
          groupFixing: await removeGroupViewOf(context, issue, group),
        })
      },

      /*
       * `12f`: the row and the folder together, or neither. A refusal on Drive the editor can
       * mend stays in the dialog; what changed meanwhile reloads the detail with the reason.
       */
      async removeGroup(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        if (issue === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)
        let group = await groupOf(context, issue, context.params.id)
        if (group === null) {
          /* Removed in another tab: the row's absence says it, so no toast, as for an article. */
          return (await isRemovedGroup(context, issue, context.params.id)) ? back() : notFound()
        }
        let dialog = async (callout: FixCallout) =>
          renderDetail(context, issue, {
            groupFixing: await removeGroupViewOf(context, issue, group, callout),
            status: IN_THE_WAY,
          })

        let outcome = await removeGroup(groupFixSetupOf(context), { id: group.id })
        switch (outcome.kind) {
          case 'removed':
            flashToast(context, GROUP_REMOVED_TOAST)
            flashIssueFixed(context, { focus: 'groups', issueId: issue.id })
            return back()
          case 'already-removed':
          case 'gone':
            return back()
          case 'has-artworks':
            flashToast(context, REMOVE_GROUP_ARTWORKS_TOAST)
            return back()
          case 'closed':
            flashToast(context, removeGroupClosedToast(outcome.issueName))
            return back()
          case 'moved':
            return dialog(movedGroupFolderCallout(folderUrl(outcome.folderId), issue.name))
          case 'foreign':
            return dialog(groupForeignFilesCallout(foreignFilesOf(outcome.files)))
          case 'not-connected':
          case 'disconnected':
            return dialog(REMOVE_GROUP_DISCONNECTED)
          case 'unavailable':
            return dialog(REMOVE_GROUP_UNAVAILABLE)
        }
      },

      /* `02g`: the dialog, in an open issue whose group has its link. */
      async askRenewGroupLink(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let group = issue === null ? null : await groupOf(context, issue, context.params.id)
        if (issue === null || group === null) return notFound()
        let listed = (await articlesOf(context).artworks.groups.listByIssue(issue.id)).find(
          (each) => each.id === group.id,
        )
        if (issue.closedAt !== null || listed?.link == null) {
          return redirect(detailHref(issue, filterOf(context)), 303)
        }
        return renderDetail(context, issue, {
          groupFixing: renewGroupLinkViewOf(context, issue, group, listed.link.key),
        })
      },

      /*
       * `02g`: the old key answers `02f` from this moment and the new one stands in the row, tinted,
       * with focus on its _Kopírovat_. A key other than the one the dialog showed writes nothing and
       * points at the link that is valid now in the same way.
       */
      async renewGroupLink(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        if (issue === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)
        let group = await groupOf(context, issue, context.params.id)
        if (group === null) {
          if (!(await isRemovedGroup(context, issue, context.params.id))) return notFound()
          flashToast(context, GROUP_LINK_GROUP_REMOVED_TOAST)
          return back()
        }
        let outcome = await articlesOf(context).links.renewGroupLink({
          at: now(),
          groupId: group.id,
          shownKey: formText(context, 'shownKey'),
        })
        switch (outcome.kind) {
          case 'renewed':
            flashToast(context, GROUP_LINK_RENEWED_TOAST)
            flashGroupChanged(context.get(Session), group.id)
            return back()
          case 'changed-meanwhile':
            flashToast(context, groupLinkChangedMeanwhileToast(group.name))
            flashGroupChanged(context.get(Session), group.id)
            return back()
          case 'closed':
            flashToast(context, renewLinkClosedToast(outcome.issueName))
            return back()
          case 'gone':
            flashToast(context, GROUP_LINK_GROUP_REMOVED_TOAST)
            return back()
        }
      },

      /* `12z`: the dialog, while the article can be removed. */
      async askRemoveArticle(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        if (issue === null || article === null) return notFound()
        let counts = await articlesOf(context).artworks.artworks.countsByArticle(issue.id)
        let liveBatches = totalOf(counts.get(article.id) ?? NO_ARTWORKS)
        if (!canRemoveArticle(articleState(article), liveBatches, issue.closedAt === null)) {
          return redirect(detailHref(issue, filterOf(context)), 303)
        }
        return renderDetail(context, issue, { fixing: await removeViewOf(context, issue, article) })
      },

      /*
       * `12z`: the row and the folder together, or neither. A refusal on Drive the editor can
       * mend stays in the dialog; what changed meanwhile reloads the detail with the reason.
       */
      async removeArticle(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        if (issue === null) return notFound()
        let filter = filterOf(context)
        let back = () => redirect(detailHref(issue, filter), 303)
        let article = await articleOf(context, issue, context.params.id)
        if (article === null) {
          /* Removed in another tab: the row's absence says it, so no toast. */
          let row = isRowId(context.params.id)
            ? await articlesOf(context).articles.findById(context.params.id)
            : null
          return row?.issueId === issue.id && row.removedAt !== null ? back() : notFound()
        }
        let dialog = async (callout: FixCallout) =>
          renderDetail(context, issue, {
            fixing: await removeViewOf(context, issue, article, callout),
            status: IN_THE_WAY,
          })

        let outcome = await removeArticle(articleFixSetupOf(context), { id: article.id })
        switch (outcome.kind) {
          case 'removed':
            flashToast(context, ARTICLE_REMOVED_TOAST)
            flashIssueFixed(context, { focus: 'articles', issueId: issue.id })
            return back()
          case 'already-removed':
          case 'gone':
          case 'too-late':
            return back()
          case 'proofreading': {
            let toast = removeArticleTakenToast(outcome.step)
            flashToast(context, toast.message, 'neutral', undefined, toast.detail)
            return back()
          }
          case 'has-artworks':
            flashToast(context, REMOVE_ARTICLE_ARTWORKS_TOAST)
            return back()
          case 'closed':
            flashToast(context, removeArticleClosedToast(outcome.issueName))
            return back()
          case 'moved':
            return dialog(movedArticleFolderCallout(folderUrl(outcome.folderId), issue.name))
          case 'foreign':
            return dialog(articleForeignFilesCallout(foreignFilesOf(outcome.files)))
          case 'not-connected':
          case 'disconnected':
            return dialog(REMOVE_ARTICLE_DISCONNECTED)
          case 'unavailable':
            return dialog(REMOVE_ARTICLE_UNAVAILABLE)
        }
      },

      /* `12y`: the cards of the authors as they are, before the final version or after it. */
      async askEditAuthors(context) {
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
      },

      /*
       * `12y`: the authors on Drive and in the row together, or neither, and only then the
       * welcome. The form carries the marking it showed, so a final version marked, cancelled or
       * replaced meanwhile writes nothing (`15d`).
       */
      async editAuthors(context) {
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
              removed === null
                ? typed
                : typed.filter((_, index) => index + 1 !== Number(removed[1]))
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
      },

      renewLink: renewLinkAction,

      /*
       * `12k`, `12l`: the handover at once, then back to the detail with a toast whose _Vrátit_
       * cancels this very handover. With `?undo=`, it is that _Vrátit_ after a cancellation: the
       * cancelled handover stands again whole, its own time and its place in the digest included.
       */
      async handOver(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        if (issue === null || article === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)
        if (issue.closedAt !== null) {
          flashToast(context, closedHandOverToast(issue.name))
          return back()
        }
        let undo = undoOf(context)
        let editor = context.auth.identity
        let outcome: HandoverOutcome
        try {
          outcome =
            undo === null
              ? await articlesOf(context).articles.handOver(
                  article.id,
                  { email: editor.email, name: editor.displayName || null },
                  now(),
                )
              : await articlesOf(context).articles.restoreHandover(article.id, undo)
        } catch {
          flashToast(context, HAND_OVER_FAILED_TOAST, 'error')
          return back()
        }
        switch (outcome.kind) {
          case 'done':
            /* _Vrátit_ answers with the row itself, as it does in `13b`, and leaves it where it
               stands: after an undo its own state already puts it there. */
            if (undo === null) {
              flashSettled(context, { at: null, id: article.id, state: 'writing' })
              flashToast(context, HANDED_OVER_TOAST, 'neutral', {
                action: `${routes.issues.cancelHandover.href({ id: String(article.id), name: issue.name })}?undo=${encodeURIComponent(stamp(outcome.at))}`,
                label: UNDO_LABEL,
              })
            }
            return back()
          case 'handed-over':
            flashRace(context, alreadyHandedOverToast(outcome.step, now()))
            return back()
          case 'proofreading':
            flashRace(context, alreadyProofreadingToast(outcome.step))
            return back()
          case 'not-handed-over':
            flashRace(context, ALREADY_CANCELLED_TOAST)
            return back()
          case 'gone':
            return notFound()
        }
      },

      /*
       * `12k`, `12l`: the cancellation at once, with _Vrátit_ that restores the handover. With
       * `?undo=`, it is the _Vrátit_ after a handover, and takes back only that one.
       */
      async cancelHandover(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let article = issue === null ? null : await articleOf(context, issue, context.params.id)
        if (issue === null || article === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)
        if (issue.closedAt !== null) {
          flashToast(context, closedCancelToast(issue.name))
          return back()
        }
        let undo = undoOf(context)
        let outcome: HandoverOutcome
        try {
          outcome = await articlesOf(context).articles.cancelHandover(
            article.id,
            now(),
            undo ?? undefined,
          )
        } catch {
          flashToast(context, CANCEL_FAILED_TOAST, 'error')
          return back()
        }
        switch (outcome.kind) {
          case 'done': {
            if (undo === null) {
              let at = article.handover === null ? null : stamp(article.handover.at)
              flashSettled(context, { at, id: article.id, state: 'handedOver' })
              flashToast(context, HANDOVER_CANCELLED_TOAST, 'neutral', {
                action: `${routes.issues.handOver.href({ id: String(article.id), name: issue.name })}?undo=${encodeURIComponent(stamp(outcome.at))}`,
                label: UNDO_LABEL,
              })
            }
            return back()
          }
          case 'handed-over':
            flashRace(context, alreadyHandedOverToast(outcome.step, now()))
            return back()
          case 'proofreading':
            flashRace(context, cancelTooLateToast(outcome.step))
            return back()
          case 'not-handed-over':
            flashRace(context, ALREADY_CANCELLED_TOAST)
            return back()
          case 'gone':
            return notFound()
        }
      },

      /* `12o`: the batch's request again, then back to the same filter with what happened. */
      async resendBatch(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let batch = issue === null ? null : await batchOf(context, issue, context.params.id)
        if (issue === null || batch === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)
        let outcome = await resendBatch(articlesOf(context).artworks, batch.id)
        switch (outcome.kind) {
          case 'sent':
          case 'already-sent':
            flashToast(context, resentToast(batch.providerEmail))
            return back()
          case 'refused':
            flashToast(context, RESEND_REFUSED_TOAST, 'error')
            return back()
          case 'pdf-gone':
            flashToast(context, RESEND_PDF_GONE_TOAST, 'error')
            return back()
          case 'folder-gone':
            flashToast(context, RESEND_FOLDER_GONE_TOAST, 'error')
            return back()
          case 'daily-cap':
            flashToast(context, RESEND_DAILY_CAP_TOAST, 'error')
            return back()
          case 'disconnected':
          case 'not-connected':
            flashToast(context, RESEND_DISCONNECTED_TOAST, 'error')
            return back()
          case 'unavailable':
            flashToast(context, RESEND_UNAVAILABLE_TOAST, 'error')
            return back()
          case 'closed':
          case 'gone':
            return notFound()
        }
      },

      async askDiscardBatch(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let batch = issue === null ? null : await batchOf(context, issue, context.params.id)
        if (issue === null || batch === null || issue.closedAt !== null) return notFound()
        /* An approved batch, or one whose consent was recorded, goes back to the table. */
        if (!canDiscardBatch(batch)) return redirect(detailHref(issue, filterOf(context)), 303)
        return renderDetail(context, issue, { discarding: discardingView(context, issue, batch) })
      },

      async discardBatch(context) {
        let issue = await issuesOf(context).store.findByName(context.params.name)
        let batch = issue === null ? null : await batchOf(context, issue, context.params.id)
        if (issue === null || batch === null) return notFound()
        let back = () => redirect(detailHref(issue, filterOf(context)), 303)
        let wasSent = formText(context, 'wasSent') === 'true'
        let outcome = await discardBatch(articlesOf(context).artworks, batch.id, wasSent)
        switch (outcome.kind) {
          case 'discarded':
            flashToast(context, discardedToast(outcome.batch.artworks.length))
            return back()
          /* The job or another editor got there first: nothing went to the bin (`12o`). */
          case 'approved':
            flashToast(context, DISCARD_APPROVED_TOAST)
            return back()
          case 'verified':
            flashToast(context, DISCARD_VERIFIED_TOAST)
            return back()
          /* A folder went missing while the dialog was open: it stays open and says which. */
          case 'folder-gone': {
            let holder = await holderOf(articlesOf(context).artworks, batch)
            let urls = holder === null ? {} : subfolderUrls(holder)
            return renderDetail(context, issue, {
              discarding: {
                ...discardingView(context, issue, batch),
                folderGone: {
                  heading: missingFoldersHeading(outcome.missing, batch.holder.kind),
                  urls,
                },
              },
              status: IN_THE_WAY,
            })
          }
          /* An action with a dialog keeps its error in the dialog (`12o`, `11c`). */
          case 'unavailable':
            return renderDetail(context, issue, {
              discarding: {
                ...discardingView(context, issue, batch),
                refusal: outcome.isPartlyBinned ? 'partly-binned' : 'unavailable',
              },
              status: IN_THE_WAY,
            })
          case 'not-connected':
          case 'disconnected':
            return renderDetail(context, issue, {
              discarding: { ...discardingView(context, issue, batch), refusal: 'disconnected' },
              status: IN_THE_WAY,
            })
          /* The provider's page sent the request while a dialog that did not say so was open:
             nothing to discard, the table now says _U poskytovatele_. Discarded in another tab,
             turned into an error of its archive, or the issue closed meanwhile: the table, or the
             closed issue's Callout, says what holds now (cz.vednemesicnik.publikace#154). */
          case 'already-sent':
          case 'not-discardable':
          case 'closed':
            return back()
          case 'gone':
            return notFound()
        }
      },

      finish: finishIssueAction,
    },
  })
}
