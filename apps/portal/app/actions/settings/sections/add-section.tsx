import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { GroupAnswers } from '../../../auth/group-answers.server.ts'
import type { GuideStore } from '../../../data/guides.server.ts'
import type { LinkStore } from '../../../data/links.server.ts'
import type { SectionStore } from '../../../data/sections.server.ts'
import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToSettings, roleLost } from '../change-steps.ts'
import type { RenderSettings } from '../render-settings.tsx'
import { addedMessage, keeperMovedMessage } from '../section-words.ts'
import { checkSection } from './section-form.ts'
import { clashErrors, readSectionValues, sectionQuestion } from './section-question.ts'

export type SectionActionDependencies = {
  answers: GroupAnswers
  /** Without the `@`. */
  domain: string
  guides: GuideStore
  links: LinkStore
  renderSettings: RenderSettings
  sections: SectionStore
}

/** _Přidat sekci_ (`20b`): the empty dialog over Settings. */
export function createShowAddSectionAction({
  renderSettings,
  sections,
}: SectionActionDependencies) {
  return createAction(routes.settings.sections.add, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let listed = await sections.list()
      let values = { groupEmail: '', keepsContent: false, name: '' }
      return renderSettings(context, context.auth.identity, {
        sectionQuestion: sectionQuestion(listed, null, values),
      })
    },
  })
}

/**
 * The dialog's _Přidat sekci_: a section at the end of the order, once its name and its group
 * hold (`checkSection`); a ticked box moves the mark to it, which the toast says.
 */
export function createAddSectionAction({
  answers,
  domain,
  renderSettings,
  sections,
}: SectionActionDependencies) {
  return createAction(routes.settings.sections.create, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let person = context.auth.identity
      let listed = await sections.list()
      let refuse = (question: ReturnType<typeof sectionQuestion>) =>
        renderSettings(context, person, { sectionQuestion: question }, { status: 400 })

      let check = await checkSection(readSectionValues(context), {
        actor: person.email,
        answers,
        domain,
        others: listed,
      })
      if (!check.ok) return refuse(sectionQuestion(listed, null, check.values, check.errors))

      let { draft } = check
      let result = await sections.add(person.email, draft, now())
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context)
        if (result.reason === 'duplicate-group' || result.reason === 'duplicate-name') {
          let fresh = await sections.list()
          return refuse(
            sectionQuestion(fresh, null, draft, clashErrors(fresh, draft, result.reason)),
          )
        }
        return backToSettings()
      }

      flashToast(context, {
        message: draft.keepsContent ? keeperMovedMessage(draft.name) : addedMessage(draft.name),
        tone: 'neutral',
      })
      return backToSettings()
    },
  })
}
