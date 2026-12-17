import { createAction } from 'remix/router'

import type { Section } from '../../../data/sections.server.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { backToSettings, idParam, type PageContext, roleLost } from '../change-steps.ts'
import { keeperNotRemovedMessage, removedMessage } from '../section-words.ts'
import type { SectionActionDependencies } from './add-section.tsx'

/**
 * The marked section cannot be removed and its row has no _Odebrat_, so only an old link or a
 * second tab comes here: back to Settings with why (`20a`).
 */
function keeperRefused(context: PageContext, section: Section): Response {
  flashToast(context, { message: keeperNotRemovedMessage(section.name), tone: 'error' })
  return backToSettings()
}

/** _Odebrat_ of a section (`20b`): the question over Settings. */
export function createAskRemoveSectionAction({
  renderSettings,
  sections,
}: SectionActionDependencies) {
  return createAction(routes.settings.sections.askRemove, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let id = idParam(context.params.id)
      let section = id === null ? null : await sections.find(id)
      if (section === null) return backToSettings()
      if (section.keepsContent) return keeperRefused(context, section)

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
      let id = idParam(context.params.id)
      let section = id === null ? null : await sections.find(id)
      if (section === null) return backToSettings()

      let result = await sections.remove(context.auth.identity.email, section.id)
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context)
        if (result.reason === 'keeps-content') return keeperRefused(context, section)
        return backToSettings()
      }
      flashToast(context, { message: removedMessage(section.name), tone: 'neutral' })
      return backToSettings()
    },
  })
}
