import { groupCountText, groupNoteLine } from '../../domain/artwork-group.ts'
import { canEditGroup, canRemoveGroup } from '../../domain/group-fixes.ts'
import { folderUrl, type Issue, issueState } from '../../domain/issue.ts'
import { absoluteUrl, artworksLinkPath, shownUrl } from '../../domain/link.ts'
import { routes } from '../../routes.ts'
import { filterOf, withFilter } from './detail-href.ts'
import type { ArrivalCheckView, GroupsView } from './detail-page.tsx'
import { newGroupHref } from './issue-parts.tsx'
import { missingView } from './missing-folders-view.ts'
import { articlesOf } from './page-context.ts'
import type { PageContext } from './render.tsx'

/**
 * _Skupiny obrazových děl_ (`12a`, `12c`, `12h`): every group of a complete issue, the newest
 * first, with _Nová skupina_ while the issue is active. An unfinished issue has none (`01a`).
 */
export async function groupsOf(
  context: PageContext,
  issue: Issue,
  changed: { id: string | null; isHeadingFocused: boolean },
  arrival: ArrivalCheckView | null,
): Promise<GroupsView | undefined> {
  let state = issueState(issue)
  if (state === 'unfinished') return undefined
  let { artworks, origin } = articlesOf(context)
  let groups = await artworks.groups.listByIssue(issue.id)
  let batches = await artworks.artworks.listByIssue(issue.id)
  let filter = filterOf(context)
  let isOpen = issue.closedAt === null
  return {
    isHeadingFocused: changed.isHeadingFocused,
    newHref: state === 'active' ? newGroupHref(issue, 'detail') : null,
    rows: groups.map((group) => {
      let url = group.link === null ? null : absoluteUrl(origin, artworksLinkPath(group.link.key))
      let ids = { id: String(group.id), name: issue.name }
      return {
        count: groupCountText(group.artworks),
        renewHref:
          isOpen && group.link !== null
            ? withFilter(routes.issues.askRenewGroupLink.href(ids), filter)
            : null,
        fixes: {
          editHref: canEditGroup(isOpen)
            ? withFilter(routes.issues.askEditGroup.href(ids), filter)
            : null,
          removeHref: canRemoveGroup(group.artworks, isOpen)
            ? withFilter(routes.issues.askRemoveGroup.href(ids), filter)
            : null,
        },
        /* A missing folder has nothing to open (`12j`); a missing `Obrazová díla` or `Licence`
           leaves the group's own folder where it is. */
        folderHref:
          group.folderId === null || group.missing.article !== null
            ? null
            : folderUrl(group.folderId),
        id: group.id,
        isChanged: group.id === changed.id,
        isClosed: state === 'closed',
        isCopyFocused: group.id === changed.id && !changed.isHeadingFocused,
        missing: missingView(issue, { ...group, kind: 'group' }, batches, arrival),
        name: group.name,
        noteLine: group.note === '' ? null : groupNoteLine(group.note),
        shown: url === null ? null : shownUrl(url),
        url,
      }
    }),
  }
}
