import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import { now } from '../../../domain/time.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToSettings, rowIdParam, roleLost } from '../change-steps.ts'
import { keeperMovedMessage, savedMessage } from '../section-words.ts'
import type { SectionActionDependencies } from './add-section.tsx'
import { checkSection } from './section-form.ts'
import { clashErrors, readSectionValues, sectionQuestion } from './section-question.ts'

/** _Upravit_ (`20b`): the section's dialog over Settings, filled in as it stands. */
export function createShowEditSectionAction({
  renderSettings,
  sections,
}: SectionActionDependencies) {
  return createAction(routes.settings.sections.edit, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let id = rowIdParam(context.params.id)
      let listed = await sections.list()
      let section = listed.find((candidate) => candidate.id === id)
      if (section === undefined) return backToSettings()

      let { groupEmail, keepsContent, name } = section
      return renderSettings(context, context.auth.identity, {
        sectionQuestion: sectionQuestion(listed, section, { groupEmail, keepsContent, name }),
      })
    },
  })
}

/**
 * The dialog's _Uložit_: the name, the group and, when the box is ticked, the mark, which moves here
 * and which the toast then says. The group is asked of the service even when it stays.
 */
export function createUpdateSectionAction({
  answers,
  domain,
  renderSettings,
  sections,
}: SectionActionDependencies) {
  return createAction(routes.settings.sections.update, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let person = context.auth.identity
      let id = rowIdParam(context.params.id)
      let listed = await sections.list()
      let section = listed.find((candidate) => candidate.id === id)
      if (section === undefined) return backToSettings()

      let refuse = (question: ReturnType<typeof sectionQuestion>) =>
        renderSettings(context, person, { sectionQuestion: question }, { status: 400 })
      let others = listed.filter((candidate) => candidate.id !== section.id)

      let check = await checkSection(readSectionValues(context), {
        actor: person.email,
        answers,
        domain,
        others,
      })
      if (!check.ok) return refuse(sectionQuestion(listed, section, check.values, check.errors))

      let { draft } = check
      let result = await sections.update(person.email, section.id, draft, now())
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context)
        if (result.reason === 'duplicate-group' || result.reason === 'duplicate-name') {
          let fresh = await sections.list()
          let errors = clashErrors(fresh, draft, result.reason)
          return refuse(sectionQuestion(fresh, section, draft, errors))
        }
        return backToSettings()
      }

      let isMarkMoved = draft.keepsContent && !section.keepsContent
      flashToast(context, {
        message: isMarkMoved ? keeperMovedMessage(draft.name) : savedMessage(draft.name),
        tone: 'neutral',
      })
      return backToSettings()
    },
  })
}
