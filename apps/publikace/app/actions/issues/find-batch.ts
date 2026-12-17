import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Issue } from '../../domain/issue.ts'
import { articlesOf } from './page-context.ts'
import type { PageContext } from './render.tsx'

/** A live batch of this issue, or `null`: an ID from another issue answers as unknown. */
export async function batchOf(context: PageContext, issue: Issue, id: string) {
  if (!isRowId(id)) return null
  let batches = await articlesOf(context).artworks.artworks.listByIssue(issue.id)
  return batches.find((batch) => batch.id === id) ?? null
}
