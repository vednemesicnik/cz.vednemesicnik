import type { Issue } from '../../domain/issue.ts'
import { checkAllDocRevisions, type DocChecks } from '../../drive/doc-revisions.server.ts'
import { routes } from '../../routes.ts'
import { recordDetailChecked } from './detail-reload.ts'
import { editorAction } from './editor-action.ts'
import { notFound } from './not-found.ts'
import { articlesOf } from './page-context.ts'
import { issuesOf, type PageContext } from './render.tsx'

/**
 * The Docs of the issue's approved articles, asked whether they were edited after their PDF
 * (cz.vednemesicnik.publikace#101, `01a`), once the detail stands (`12q`): what Drive said is recorded and the rows read it.
 * Only an open issue, and only the Docs not asked about a few minutes ago (#1122); without an
 * account or an answer the records stand as they are.
 */
async function recheckDocRevisions(context: PageContext, issue: Issue): Promise<DocChecks> {
  let nothing: DocChecks = { moved: [], revised: [] }
  if (issue.closedAt !== null) return nothing
  let { articles, artworks } = articlesOf(context)
  let { trust } = artworks
  let targets = (await articles.listDocCheckTargets(issue.id)).filter(
    (target) => !trust.isDocFresh(target.articleId, target.markedAt),
  )
  if (targets.length === 0) return nothing
  let token = await artworks.token()
  if (!token.ok) return nothing
  return checkAllDocRevisions(
    {
      articles,
      asked: (target) => trust.askedDoc(target.articleId, target.markedAt),
      docChanges: artworks.docChanges(token.accessToken),
      files: artworks.files(token.accessToken),
    },
    targets,
  )
}

/* `12q`: what the detail asks once it stands. What changed is recorded, and kept for the
   reload the page's island starts, and the answer lists the articles whose rows change, so
   the island knows what to wait for. No toast and no redirect, as `checkMarkedFolders`. */
export const checkDocRevisionsAction = editorAction(
  routes.issues.checkDocRevisions,
  async (context) => {
    let issue = await issuesOf(context).store.findByName(context.params.name)
    if (issue === null) return notFound()
    let found = await recheckDocRevisions(context, issue)
    let changed = [...found.revised, ...found.moved]
    if (changed.length > 0) recordDetailChecked(context, issue.name, found.revised)
    return Response.json({ changed })
  },
)
