import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Section } from '../../../data/sections.server.ts'
import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToSettings, rowIdParam, type PageContext, roleLost } from '../change-steps.ts'
import { KEEPER_NOT_REMOVED, notEmptyMessage, removedMessage } from '../section-words.ts'
import type { SectionActionDependencies } from './add-section.tsx'

/**
 * The marked section cannot be removed and its row has no _Odebrat_, so only an old link or a
 * second tab comes here: back to Settings with why (`20a`).
 */
function keeperRefused(context: PageContext): Response {
  flashToast(context, { message: KEEPER_NOT_REMOVED, tone: 'error' })
  return backToSettings()
}

/**
 * A section that holds links has no _Odebrat_ either: an old link or a second tab, back to Settings
 * with why (`20a`).
 */
function notEmptyRefused(context: PageContext, section: Section): Response {
  flashToast(context, { message: notEmptyMessage(section.name), tone: 'error' })
  return backToSettings()
}

/** _Odebrat_ of a section (`20b`): the question over Settings, for an empty one alone. */
export function createAskRemoveSectionAction({
  links,
  renderSettings,
  sections,
}: SectionActionDependencies) {
  return createAction(routes.settings.sections.askRemove, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let id = rowIdParam(context.params.id)
      let section = id === null ? null : await sections.find(id)
      if (section === null) return backToSettings()
      if (section.keepsContent) return keeperRefused(context)
      let live = await links.list()
      if (live.some((link) => link.sectionId === section.id)) {
        return notEmptyRefused(context, section)
      }

      return renderSettings(context, context.auth.identity, {
        question: { kind: 'section', section },
      })
    },
  })
}

/** The question's _Odebrat sekci_: the section goes; its group in Google stays. */
export function createRemoveSectionAction({ sections }: SectionActionDependencies) {
  return createAction(routes.settings.sections.remove, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let id = rowIdParam(context.params.id)
      let section = id === null ? null : await sections.find(id)
      if (section === null) return backToSettings()

      let result = await sections.remove(context.auth.identity.email, section.id, now())
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context)
        if (result.reason === 'keeps-content') return keeperRefused(context)
        if (result.reason === 'not-empty') return notEmptyRefused(context, section)
        return backToSettings()
      }
      flashToast(context, { message: removedMessage(section.name), tone: 'neutral' })
      return backToSettings()
    },
  })
}
