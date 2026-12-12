import { createController } from 'remix/router'

import type { SignedInUntilCookie } from '../../auth/session.server.ts'
import { requireEditor } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { cancelFinalVersionAction } from './cancel-final-version.ts'
import { checkArticleFoldersAction } from './check-article-folders.ts'
import { checkDocRevisionsAction } from './check-doc-revisions.ts'
import { checkGroupFoldersAction } from './check-group-folders.ts'
import { checkIssueFoldersAction } from './check-issue-folders.ts'
import { checkMarkedFoldersAction } from './check-marked-folders.ts'
import { askCloseIssueAction, closeIssueAction } from './close-issue.ts'
import { askDiscardBatchAction, discardBatchAction } from './discard-batch.ts'
import { askEditAuthorsAction, editAuthorsAction } from './edit-authors.ts'
import { askEditGroupAction, editGroupAction } from './edit-group.ts'
import { finishIssueAction } from './finish-issue.ts'
import { cancelHandoverAction, handOverAction } from './handover.ts'
import { createGroupAction, newGroupAction } from './new-group.ts'
import { createIssueAction, newIssueAction } from './new-issue.ts'
import { askRemoveArticleAction, removeArticleAction } from './remove-article.ts'
import { askRemoveGroupAction, removeGroupAction } from './remove-group.ts'
import { askRemoveIssueAction, removeIssueAction } from './remove-issue.ts'
import { askRenameArticleAction, renameArticleAction } from './rename-article.ts'
import { askRenameIssueAction, renameIssueAction } from './rename-issue.ts'
import { askRenewGroupLinkAction, renewGroupLinkAction } from './renew-group-link.ts'
import { askRenewLinkAction, renewLinkAction } from './renew-link.ts'
import { askReopenIssueAction, reopenIssueAction } from './reopen-issue.ts'
import { askReplaceFinalVersionAction, replaceFinalVersionAction } from './replace-final-version.ts'
import { resendBatchAction } from './resend-batch.ts'
import { resendClausesAction } from './resend-clauses.ts'
import { showIssueAction } from './show-issue.ts'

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
      checkGroupFolders: checkGroupFoldersAction,
      checkIssueFolders: checkIssueFoldersAction,
      askClose: askCloseIssueAction,
      close: closeIssueAction,
      askReopen: askReopenIssueAction,
      reopen: reopenIssueAction,
      askRename: askRenameIssueAction,
      rename: renameIssueAction,
      askRemove: askRemoveIssueAction,
      remove: removeIssueAction,
      newGroup: newGroupAction,
      createGroup: createGroupAction,
      askRenewLink: askRenewLinkAction,
      cancelFinalVersion: cancelFinalVersionAction,
      askReplaceFinalVersion: askReplaceFinalVersionAction,
      replaceFinalVersion: replaceFinalVersionAction,
      resendClauses: resendClausesAction,
      askRenameArticle: askRenameArticleAction,
      renameArticle: renameArticleAction,
      askEditGroup: askEditGroupAction,
      editGroup: editGroupAction,
      askRemoveGroup: askRemoveGroupAction,
      removeGroup: removeGroupAction,
      askRenewGroupLink: askRenewGroupLinkAction,
      renewGroupLink: renewGroupLinkAction,
      askRemoveArticle: askRemoveArticleAction,
      removeArticle: removeArticleAction,
      askEditAuthors: askEditAuthorsAction,
      editAuthors: editAuthorsAction,
      renewLink: renewLinkAction,
      handOver: handOverAction,
      cancelHandover: cancelHandoverAction,
      resendBatch: resendBatchAction,
      askDiscardBatch: askDiscardBatchAction,
      discardBatch: discardBatchAction,
      finish: finishIssueAction,
    },
  })
}
