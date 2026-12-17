import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { LinkStore } from '../../data/links.server.ts'
import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { accessOf } from '../../auth/access.server.ts'
import { sectionKey } from './link-access.ts'
import { checkLink, readLinkValues } from './link-form.ts'
import { backToLinks, changedMeanwhile, notFound } from './link-steps.ts'
import { addedMessage } from './link-words.ts'
import { linkQuestion, type RenderLinks } from './render-links.tsx'

export type LinkActionDependencies = { links: LinkStore; renderLinks: RenderLinks }

/**
 * _Přidat odkaz_ (`15b`): the empty dialog over Odkazy, its section the one whose head the person
 * came from. Somebody who keeps no section has no such dialog.
 */
export function createShowAddLinkAction({ renderLinks }: LinkActionDependencies) {
  return createAction(routes.links.add, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { membership } = await accessOf(context, person)
      let empty = { description: '', label: '', section: '', url: '' }
      let question = linkQuestion(membership, null, empty)
      if (question.options.length === 0) return notFound()

      let asked = context.url.searchParams.get('section')
      let section = question.options.find((option) => option.key === asked) ?? question.options[0]!
      question.values.section = section.key
      return renderLinks(context, person, membership, { dialog: question })
    },
  })
}

/** The dialog's _Přidat odkaz_: the link at the end of its section, once its fields hold. */
export function createAddLinkAction({ links, renderLinks }: LinkActionDependencies) {
  return createAction(routes.links.create, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { keeper, membership } = await accessOf(context, person)
      let options = linkQuestion(membership, null, readLinkValues(context)).options
      if (options.length === 0) return notFound()

      let check = checkLink(readLinkValues(context), new Set(options.map(({ key }) => key)))
      if (!check.ok) {
        let dialog = linkQuestion(membership, null, check.values, check.errors)
        return renderLinks(context, person, membership, { dialog }, { status: 400 })
      }

      let { draft } = check
      let result = await links.add(keeper, draft, now())
      if (!result.ok) return changedMeanwhile(context)
      flashToast(context, { message: addedMessage(draft.label), tone: 'neutral' })
      return backToLinks(`section-${sectionKey(draft.sectionId)}`)
    },
  })
}
