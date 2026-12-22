import {
  checkPerson,
  type PersonCheck,
  type PersonFieldError,
  type PersonInput,
  ROLE_GONE_MESSAGE,
} from '../../domain/public/roster-form.ts'
import {
  PERSON_EMAIL_FIELD,
  PERSON_JOINED_ON_FIELD,
  PERSON_NAME_FIELD,
  PERSON_ROLE_FIELD,
} from './public/person-form.tsx'

/**
 * What the form of a person sent. `focusedEmail` is the number of the address field to go on in
 * after one was added or removed, `null` when the form was sent to be saved. `hasRoleGone` is a
 * chosen role the roster no longer has, which `input` leaves out.
 */
export type SentPerson = { focusedEmail: number | null; hasRoleGone: boolean; input: PersonInput }

/** The error at the roles when one of those chosen was removed meanwhile. */
export const ROLE_GONE_ERROR: PersonFieldError = { key: 'roles', message: ROLE_GONE_MESSAGE }

/** What a form redrawn with an address field added or gone says: only that a chosen role is gone. */
export function redrawnErrors({
  hasRoleGone,
}: Pick<SentPerson, 'hasRoleGone'>): PersonFieldError[] {
  return hasRoleGone ? [ROLE_GONE_ERROR] : []
}

/** The form's rules over what was sent, and that every chosen role still stands. */
export function checkSentPerson(
  { hasRoleGone, input }: Pick<SentPerson, 'hasRoleGone' | 'input'>,
  today: string,
): PersonCheck {
  let checked = checkPerson(input, today)
  if (!hasRoleGone) return checked
  let errors = checked.ok ? [] : checked.errors
  let isBeforeRoles = ({ key }: PersonFieldError) => key === 'name'
  return {
    errors: [
      ...errors.filter(isBeforeRoles),
      ROLE_GONE_ERROR,
      ...errors.filter((error) => !isBeforeRoles(error) && error.key !== 'roles'),
    ],
    ok: false,
  }
}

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
  let removed = Number(/^remove-email-(\d+)$/.exec(intent)?.[1] ?? 0)
  if (intent === 'add-email') emails = [...emails, '']
  if (removed > 0) emails = emails.filter((_, index) => index + 1 !== removed)
  if (emails.length === 0) emails = ['']
  let focusedEmail = intent === 'add-email' ? emails.length : null
  if (removed > 0) focusedEmail = Math.min(removed, emails.length)
  let roleIds = texts(PERSON_ROLE_FIELD)
  return {
    focusedEmail,
    hasRoleGone: roleIds.some((id) => !knownRoleIds.includes(id)),
    input: {
      emails,
      joinedOn: text(PERSON_JOINED_ON_FIELD),
      name: text(PERSON_NAME_FIELD),
      roleIds: roleIds.filter((id) => knownRoleIds.includes(id)),
    },
  }
}
