import type { GroupFixSetup } from '../../drive/group-fixes.server.ts'
import { articlesOf } from './page-context.ts'
import { issuesOf, type PageContext } from './render.tsx'

/** What the fixes of a group need: the group store, the article store for its folder marks, Drive. */
export function groupFixSetupOf(context: PageContext): GroupFixSetup {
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
