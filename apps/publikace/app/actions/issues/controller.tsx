import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'

import type { SignedInUntilCookie } from '../../auth/session.server.ts'
import type { GroupRow } from '../../data/artwork-groups.server.ts'
import type { ListedBatch } from '../../data/artworks.server.ts'
import { isFormKey, newKey } from '../../data/key.server.ts'
import { isRowId } from '../../data/row-id.server.ts'
import {
  CHECK_UNAVAILABLE_TOAST,
  checkedToast,
  missingFoldersHeading,
  RESEND_FOLDER_GONE_TOAST,
} from '../../domain/article-folders.ts'
import { GROUP_CREATED_TOAST } from '../../domain/artwork-group.ts'
import {
  type ArtworkFilter,
  canDiscardBatch,
  DISCARD_APPROVED_TOAST,
  DISCARD_VERIFIED_TOAST,
  discardedToast,
  driveFileUrl,
  isRequestSent,
  RESEND_DAILY_CAP_TOAST,
  RESEND_DISCONNECTED_TOAST,
  RESEND_PDF_GONE_TOAST,
  RESEND_REFUSED_TOAST,
  RESEND_UNAVAILABLE_TOAST,
  resentToast,
} from '../../domain/artwork.ts'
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
import type { FixCallout } from '../../domain/issue-fixes.ts'
import { folderUrl, type Issue, type IssueFilter, issueState } from '../../domain/issue.ts'
import {
  GROUP_LINK_GROUP_REMOVED_TOAST,
  GROUP_LINK_RENEWED_TOAST,
  groupLinkChangedMeanwhileToast,
  renewGroupLinkTitle,
  renewLinkClosedToast,
} from '../../domain/link.ts'
import { now } from '../../domain/time.ts'
import { checkArticleFolders, recordedMissing } from '../../drive/article-folders.server.ts'
import { discardBatch, holderOf, resendBatch } from '../../drive/artworks-setup.server.ts'
import { editGroup, type GroupFixSetup, removeGroup } from '../../drive/group-fixes.server.ts'
import { createGroup, groupSetupOf } from '../../drive/group-setup.server.ts'
import { type Person, requireEditor } from '../../middleware/auth.server.ts'
import { DriveAccount } from '../../middleware/drive-account.server.ts'
import { flashToast } from '../../middleware/toasts.server.ts'
import { routes } from '../../routes.ts'
import { answeredFrom, askedFrom } from './asked-from.ts'
import { cancelFinalVersionAction } from './cancel-final-version.ts'
import { checkArticleFoldersAction } from './check-article-folders.ts'
import { checkDocRevisionsAction } from './check-doc-revisions.ts'
import { checkIssueFoldersAction } from './check-issue-folders.ts'
import { checkMarkedFoldersAction } from './check-marked-folders.ts'
import { askCloseIssueAction, closeIssueAction } from './close-issue.ts'
import { detailHref, filterOf, withFilter } from './detail-href.ts'
import { flashGroupChanged } from './detail-marks.ts'
import type { DiscardView } from './detail-page.tsx'
import { askEditAuthorsAction, editAuthorsAction } from './edit-authors.ts'
import { finishIssueAction } from './finish-issue.ts'
import { foreignFilesOf } from './foreign-files.ts'
import type { GroupFixView, NewGroupDialogView } from './group-fix-dialogs.tsx'
import { cancelHandoverAction, handOverAction } from './handover.ts'
import { type ReturnTo, stepBackHref } from './issue-parts.tsx'
import { subfolderUrls } from './missing-folders-view.ts'
import { createIssueAction, newIssueAction } from './new-issue.ts'
import { notFound } from './not-found.ts'
import { articlesOf, formText } from './page-context.ts'
import { askRemoveArticleAction, removeArticleAction } from './remove-article.ts'
import { askRemoveIssueAction, removeIssueAction } from './remove-issue.ts'
import { askRenameArticleAction, renameArticleAction } from './rename-article.ts'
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
import { askReplaceFinalVersionAction, replaceFinalVersionAction } from './replace-final-version.ts'
import { resendClausesAction } from './resend-clauses.ts'
import { showIssueAction } from './show-issue.ts'
import { flashTokenFailure } from './token-failure-toast.ts'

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
      checkArticleFolders: checkArticleFoldersAction,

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
      cancelFinalVersion: cancelFinalVersionAction,
      askReplaceFinalVersion: askReplaceFinalVersionAction,
      replaceFinalVersion: replaceFinalVersionAction,
      resendClauses: resendClausesAction,
      askRenameArticle: askRenameArticleAction,
      renameArticle: renameArticleAction,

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

      askRemoveArticle: askRemoveArticleAction,
      removeArticle: removeArticleAction,
      askEditAuthors: askEditAuthorsAction,
      editAuthors: editAuthorsAction,
      renewLink: renewLinkAction,
      handOver: handOverAction,
      cancelHandover: cancelHandoverAction,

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
