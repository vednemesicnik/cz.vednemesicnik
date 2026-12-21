import type { PersonInput } from '../../domain/public/roster-form.ts'
import {
  PERSON_EMAIL_FIELD,
  PERSON_JOINED_ON_FIELD,
  PERSON_NAME_FIELD,
  PERSON_ROLE_FIELD,
} from './public/person-form.tsx'

/** What the form of a person sent, and what for: a save, or a change of its address fields. */
export type SentPerson = { input: PersonInput; isFieldsChange: boolean }

/**
 * The form as sent, with one address field at least. _Přidat e-mail_ and _Odebrat_ reach the
 * server only without the browser's runtime, and come back as the form with the field added or
 * gone.
 */
export function readSentPerson(form: FormData, knownRoleIds: readonly string[]): SentPerson {
  let text = (name: string) => {
    let value = form.get(name)
    return typeof value === 'string' ? value : ''
  }
  let texts = (name: string) => form.getAll(name).filter((value) => typeof value === 'string')
  let emails = texts(PERSON_EMAIL_FIELD)
  let intent = text('intent')
  let removed = /^remove-email-(\d+)$/.exec(intent)
  if (intent === 'add-email') emails = [...emails, '']
  if (removed !== null) emails = emails.filter((_, index) => index + 1 !== Number(removed[1]))
  return {
    input: {
      emails: emails.length === 0 ? [''] : emails,
      joinedOn: text(PERSON_JOINED_ON_FIELD),
      name: text(PERSON_NAME_FIELD),
      roleIds: texts(PERSON_ROLE_FIELD).filter((id) => knownRoleIds.includes(id)),
    },
    isFieldsChange: intent === 'add-email' || removed !== null,
  }
}
