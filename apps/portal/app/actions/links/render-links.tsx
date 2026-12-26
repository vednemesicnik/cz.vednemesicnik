import { takeMove } from '@vednemesicnik/server-kit/order.server.ts'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { LinkStore } from '../../data/links.server.ts'
import { canKeep, type Membership } from '../../domain/membership.ts'
import type { SignedInPerson } from '../../middleware/auth.server.ts'
import type { PageContext } from '../settings/change-steps.ts'
import { EVERYONE_KEY, sectionKey } from './link-access.ts'
import type { LinkQuestion } from './link-dialog.tsx'
import type { LinkValues } from './link-form.ts'
import { EVERYONE_NAME } from './link-words.ts'
import { type LinkGroup, LinksPage } from './links-page.tsx'

type PageState = {
  dialog?: LinkQuestion
  orderKey?: string
}

/** Draws Odkazy, with a dialog over it or one section being ordered. */
export type RenderLinks = (
  context: PageContext,
  person: SignedInPerson,
  membership: Membership,
  state?: PageState,
  init?: ResponseInit,
) => Promise<Response>

/**
 * The sections the person is in, in their order, then _Pro všechny_, each with whether the person
 * may keep it.
 */
export function groupsOf(
  membership: Membership,
): { canKeep: boolean; key: string; name: string; sectionId: string | null }[] {
  let groups = membership.sections.map((section) => ({
    canKeep: canKeep(membership, section.id),
    key: sectionKey(section.id),
    name: section.name,
    sectionId: section.id as string | null,
  }))
  groups.push({
    canKeep: canKeep(membership, null),
    key: EVERYONE_KEY,
    name: EVERYONE_NAME,
    sectionId: null,
  })
  return groups
}

/** The dialog of `15b` over the sections the person may keep, with what was sent. */
export function linkQuestion(
  membership: Membership,
  link: LinkQuestion['link'],
  values: LinkValues,
  errors: LinkQuestion['errors'] = {},
): LinkQuestion {
  let options = groupsOf(membership)
    .filter((group) => group.canKeep)
    .map(({ key, name }) => ({ key, name }))
  return { errors, link, options, values }
}

/** The page of Odkazy (`15a`), for every action that answers with it. */
export function createRenderLinks({ links }: { links: LinkStore }): RenderLinks {
  return async (context, person, membership, state = {}, init) => {
    let all = await links.list()
    let groups: LinkGroup[] = groupsOf(membership).map((group) => ({
      canKeep: group.canKeep,
      key: group.key,
      links: all.filter((link) => link.sectionId === group.sectionId),
      name: group.name,
    }))
    return context.render(
      <LinksPage
        dialog={state.dialog}
        groups={groups}
        move={takeMove(context)}
        orderKey={state.orderKey}
        person={person}
        toast={takeToast(context)}
      />,
      init,
    )
  }
}
