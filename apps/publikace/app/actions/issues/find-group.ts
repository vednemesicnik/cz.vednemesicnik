import type { GroupRow } from '../../data/artwork-groups.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Issue } from '../../domain/issue.ts'
import { articlesOf } from './page-context.ts'
import type { PageContext } from './render.tsx'

/** A committed group of this issue that is not removed, by the ID in the address. */
export async function groupOf(
  context: PageContext,
  issue: Issue,
  id: string,
): Promise<GroupRow | null> {
  if (!isRowId(id)) return null
  let group = await articlesOf(context).artworks.groups.findById(id)
  if (group === null || group.issueId !== issue.id || group.createdAt === null) return null
  return group.removedAt === null ? group : null
}

/** Whether the group in the address was this issue's and is removed now (`12f`). */
export async function isRemovedGroup(
  context: PageContext,
  issue: Issue,
  id: string,
): Promise<boolean> {
  if (!isRowId(id)) return false
  let group = await articlesOf(context).artworks.groups.findById(id)
  return group?.issueId === issue.id && group.removedAt !== null
}
