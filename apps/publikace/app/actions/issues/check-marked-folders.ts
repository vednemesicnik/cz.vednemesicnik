import type { Issue } from '../../domain/issue.ts'
import { now } from '../../domain/time.ts'
import {
  type ArticleFolderIds,
  checkArticleFolders,
  recordedMissing,
} from '../../drive/article-folders.server.ts'
import { checkIssueFolders, recordedIssueMissing } from '../../drive/issue-folders.server.ts'
import { routes } from '../../routes.ts'
import { recordDetailChecked } from './detail-reload.ts'
import { editorAction } from './editor-action.ts'
import type { FoldersHolder } from './missing-folders-view.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { issuesOf, type PageContext } from './render.tsx'

/**
 * The issue, its articles and its groups that have a folder on record as missing, asked again
 * after the detail stands: the record goes for a folder that is back (`12j`). An article's or a
 * group's mark asks after the issue's folders too, because its folder is missing also when the
 * whole issue folder is in the bin, and the bin shows only that one, which the detail then names
 * instead. Without an account or an answer from Drive, the records stand as they are.
 */
async function recheckMissing(context: PageContext, issue: Issue): Promise<boolean> {
  let { articles, artworks } = articlesOf(context)
  let isMarked = (holder: Pick<FoldersHolder, 'missing'>) => recordedMissing(holder).length > 0
  let marked: (ArticleFolderIds & Pick<FoldersHolder, 'missing'>)[] = [
    ...(await articles.listCreated(issue.id))
      .filter(isMarked)
      .map((article) => ({ ...article, kind: 'article' as const })),
    ...(await artworks.groups.listByIssue(issue.id))
      .filter(isMarked)
      .map((group) => ({ ...group, kind: 'group' as const })),
  ]
  let issueMarks = recordedIssueMissing(issue)
  if (marked.length === 0 && issueMarks.length === 0) return false
  let token = await artworks.token()
  if (!token.ok) return false
  let folders = artworks.folders(token.accessToken)
  let issueCheck = await checkIssueFolders({ folders, issues: issuesOf(context).store, now }, issue)
  let isChanged = issueCheck !== 'unavailable' && !isSameKinds(issueMarks, issueCheck.missing)
  let deps = { articles, folders, groups: artworks.groups, now }
  for (let holder of marked) {
    let check = await checkArticleFolders(deps, holder)
    if (check !== 'unavailable' && !isSameKinds(recordedMissing(holder), check.missing)) {
      isChanged = true
    }
  }
  return isChanged
}

function isSameKinds(recorded: readonly string[], found: readonly string[]): boolean {
  return recorded.length === found.length && recorded.every((kind) => found.includes(kind))
}

/* `12j`: what the detail's Callouts ask once the page stands. The records change and the
   Callouts read them on the page's next render, so this says only whether a record
   changed, which is when the page's island reloads it: no toast, whether Drive answered or
   not, and never a redirect. That a record changed is kept for that reload, which asks
   nothing again. */
export const checkMarkedFoldersAction = editorAction(
  routes.issues.checkMarkedFolders,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    if (issue === null) return notFound()
    let changed = await recheckMissing(context, issue)
    if (changed) recordDetailChecked(context, issue.name, [])
    return Response.json({ changed })
  },
)
