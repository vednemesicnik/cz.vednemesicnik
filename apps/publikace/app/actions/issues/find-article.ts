import type { Article } from '../../data/articles.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Issue } from '../../domain/issue.ts'
import { articlesOf } from './page-context.ts'
import type { PageContext } from './render.tsx'

/** A created article of this issue, or `null`: an ID from another issue answers as unknown. */
export async function articleOf(
  context: PageContext,
  issue: Issue,
  id: string,
): Promise<Article | null> {
  if (!isRowId(id)) return null
  let created = await articlesOf(context).articles.listCreated(issue.id)
  return created.find((each) => each.id === id) ?? null
}
