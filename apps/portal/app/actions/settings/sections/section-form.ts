import {
  checkAddress,
  MEMBERSHIP_UNAVAILABLE_MESSAGE,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'

import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'
import type { Section, SectionDraft } from '../../../data/sections.server.ts'
import {
  duplicateGroupMessage,
  duplicateNameMessage,
  NAME_MAX_LENGTH,
  NAME_MISSING,
  NAME_TOO_LONG,
} from '../section-words.ts'

/** What the section's dialog was sent with, as it is drawn again. */
export type SectionValues = { groupEmail: string; keepsContent: boolean; name: string }

/** Why a field was refused, by field. */
export type SectionErrors = { group?: string; name?: string }

export type SectionCheck =
  | { draft: SectionDraft; ok: true }
  | { errors: SectionErrors; ok: false; values: SectionValues }

/**
 * Checks what an administrator sent for a section (`20b`): a name, unique; a group on the domain,
 * which no other section has and the membership service knows. The service is asked on every save,
 * also when the group stays, so a group missing from its `allowedGroups` shows here and not as a
 * section nobody sees.
 *
 * @param input.actor Who asks the service: whether they are a member does not matter, only that the
 *   service knows the group.
 * @param input.others The other sections, which the name and the group must not repeat.
 */
export async function checkSection(
  values: SectionValues,
  input: { actor: string; answers: GroupAnswers; domain: string; others: readonly Section[] },
): Promise<SectionCheck> {
  let name = values.name.trim()
  let errors: SectionErrors = {}

  if (name === '') errors.name = NAME_MISSING
  else if ([...name].length > NAME_MAX_LENGTH) errors.name = NAME_TOO_LONG
  else if (input.others.some((section) => section.name === name)) {
    errors.name = duplicateNameMessage(name)
  }

  let address = checkAddress(values.groupEmail, input.domain)
  let groupEmail = address.ok ? address.email : values.groupEmail.trim()
  if (!address.ok) errors.group = address.message
  else {
    let holder = input.others.find((section) => section.groupEmail === groupEmail)
    if (holder !== undefined) errors.group = duplicateGroupMessage(holder.name)
  }

  /* Asked only once everything else holds, so a refused name costs no call to the service. */
  if (errors.name === undefined && errors.group === undefined) {
    let answer = await input.answers.ask(input.actor, groupEmail, { retry: true })
    if (answer.status === 'unknown-group') errors.group = unknownGroupMessage(groupEmail)
    if (answer.status === 'unavailable') errors.group = MEMBERSHIP_UNAVAILABLE_MESSAGE
  }

  if (errors.name !== undefined || errors.group !== undefined) {
    return { errors, ok: false, values: { ...values, groupEmail, name } }
  }
  return { draft: { groupEmail, keepsContent: values.keepsContent, name }, ok: true }
}
