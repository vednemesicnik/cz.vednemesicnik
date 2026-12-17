import type { Section, SectionDraft } from '../../../data/sections.server.ts'
import type { SectionQuestion } from '../section-dialog.tsx'
import { formText, type PageContext } from '../change-steps.ts'
import { duplicateGroupMessage, duplicateNameMessage } from '../section-words.ts'
import type { SectionErrors, SectionValues } from './section-form.ts'

/** What the section's dialog sent. A disabled box is not sent, so the marked section reads unmarked. */
export function readSectionValues(context: PageContext): SectionValues {
  return {
    groupEmail: formText(context, 'group'),
    keepsContent: formText(context, 'keepsContent') === 'on',
    name: formText(context, 'name'),
  }
}

/**
 * The dialog of `20b` over the sections as they stand: for `section`, or a new one when `null`,
 * with what was sent and why it was refused.
 */
export function sectionQuestion(
  sections: readonly Section[],
  section: Section | null,
  values: SectionValues,
  errors: SectionErrors = {},
): SectionQuestion {
  let keeper = sections.find((candidate) => candidate.keepsContent && candidate.id !== section?.id)
  return {
    errors,
    keeperName: keeper?.name ?? null,
    section:
      section === null
        ? null
        : { id: section.id, isMarked: section.keepsContent, name: section.name },
    values,
  }
}

/**
 * The field's error when the store refused a name or a group another administrator took between
 * the check and the save.
 */
export function clashErrors(
  sections: readonly Section[],
  draft: SectionDraft,
  reason: 'duplicate-group' | 'duplicate-name',
): SectionErrors {
  if (reason === 'duplicate-name') return { name: duplicateNameMessage(draft.name) }
  let holder = sections.find((section) => section.groupEmail === draft.groupEmail)
  return { group: duplicateGroupMessage(holder?.name ?? draft.groupEmail) }
}
