import { createAction } from 'remix/router'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { accessOf } from '../../auth/access.server.ts'
import type { GuideSummary } from '../../data/guides.server.ts'
import type { Membership } from '../../domain/membership.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { SHARED_KEY, visibilityKey } from './guide-access.ts'
import { SHARED_GROUP_TITLE } from './guide-words.ts'
import { type GuideGroup, GuidesPage } from './guides-page.tsx'
import type { GuideDependencies } from './render-guides.tsx'
import { visibilityOptions } from './render-guides.tsx'

/**
 * The guides the person may read, by group: their sections in the order Settings gives them, then
 * the shared ones. A group without a guide is left out.
 */
export function guideGroups(membership: Membership, guides: readonly GuideSummary[]): GuideGroup[] {
  let groups: GuideGroup[] = membership.sections.map((section) => ({
    guides: guides.filter(({ sectionId }) => sectionId === section.id),
    key: visibilityKey(section.id),
    name: section.name,
  }))
  groups.push({
    guides: guides.filter(({ sectionId }) => sectionId === null),
    key: SHARED_KEY,
    name: SHARED_GROUP_TITLE,
  })
  return groups.filter((group) => group.guides.length > 0)
}

/** Návody (`12a`). */
export function createShowGuidesAction({ guides }: GuideDependencies) {
  return createAction(routes.guides.index, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { membership } = await accessOf(context, person)
      return context.render(
        <GuidesPage
          canWrite={visibilityOptions(membership, '').length > 0}
          groups={guideGroups(membership, await guides.list())}
          person={person}
          toast={takeToast(context)}
        />,
      )
    },
  })
}
