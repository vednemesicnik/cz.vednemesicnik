import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { now } from '../../domain/time.ts'
import { requirePerson } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { formText, rowIdParam } from '../settings/change-steps.ts'
import type { LinkActionDependencies } from './add-link.tsx'
import { accessOf } from '../../auth/access.server.ts'
import { isKeptBy, sectionKey } from './link-access.ts'
import { checkLink, readLinkValues } from './link-form.ts'
import { backToLinks, changedMeanwhile, notFound } from './link-steps.ts'
import { savedMessage } from './link-words.ts'
import { linkQuestion } from './render-links.tsx'

/** _Upravit_ (`15b`): the link's dialog over Odkazy, filled in as it stands. */
export function createShowEditLinkAction({ links, renderLinks }: LinkActionDependencies) {
  return createAction(routes.links.edit, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { membership } = await accessOf(context, person)
      let id = rowIdParam(context.params.id)
      let link = id === null ? null : await links.find(id)
      if (!isKeptBy(membership, link) || link.isRemoved) return notFound()

      let values = {
        description: link.description ?? '',
        label: link.label,
        section: sectionKey(link.sectionId),
        url: link.url,
      }
      let dialog = linkQuestion(membership, { id: link.id, version: link.version }, values)
      return renderLinks(context, person, membership, { dialog })
    },
  })
}

/**
 * The dialog's _Uložit_, on the version the dialog was drawn with: a link somebody saved or
 * removed meanwhile is left as it is and the page shows it so. Another section moves the link to
 * its end, which the person must be able to keep too.
 */
export function createUpdateLinkAction({ links, renderLinks }: LinkActionDependencies) {
  return createAction(routes.links.update, {
    middleware: [requirePerson()],
    async handler(context) {
      let person = context.auth.identity
      let { keeper, membership } = await accessOf(context, person)
      let id = rowIdParam(context.params.id)
      let link = id === null ? null : await links.find(id)
      if (!isKeptBy(membership, link)) return notFound()

      let version = Number(formText(context, 'version'))
      let drawn = { id: link.id, version }
      let options = linkQuestion(membership, drawn, readLinkValues(context)).options
      let check = checkLink(readLinkValues(context), new Set(options.map(({ key }) => key)))
      if (!check.ok) {
        let dialog = linkQuestion(membership, drawn, check.values, check.errors)
        return renderLinks(context, person, membership, { dialog }, { status: 400 })
      }

      let { draft } = check
      let result = await links.update(keeper, link.id, version, draft, now())
      if (!result.ok) return changedMeanwhile(context, `link-${link.id}`)
      flashToast(context, { message: savedMessage(draft.label), tone: 'neutral' })
      return backToLinks(`link-${link.id}`)
    },
  })
}
