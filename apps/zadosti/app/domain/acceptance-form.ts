import { formText } from './form-text.ts'
import type { RosterLookup, RosterPerson } from './roster.ts'

/**
 * _Přijmout do redakce_ (`22d`, `22e`): whom an editor-in-chief may accept, and the form that says
 * whom they did accept and in which roles.
 */

/** The choice of somebody the roster does not have yet, beside the people's IDs. */
export const NEW_PERSON = 'new'

export const ACCEPT_FIELDS = {
  /** Set by the form that only finishes an acceptance the roster already has (`22l`). */
  finish: 'finish',
  person: 'person',
  role: 'role',
  /** Everybody the roster matched for the dialog, so a roster that changed since is noticed (`22j`). */
  seen: 'seen',
} as const

/** The IDs offered, `NEW_PERSON` last. */
export type AcceptChoices = {
  ids: string[]
  /** The one choice there is, which the dialog says as a sentence instead of asking. */
  only: string | null
}

/**
 * Whom the enrolment may be accepted as: whoever has its address, whatever their name, since the
 * roster gives an address to nobody else; without them a namesake, or a new person.
 */
export function acceptChoices({ people }: Pick<RosterLookup, 'people'>): AcceptChoices {
  let owner = people.find(({ match }) => match !== 'name')
  let ids = owner === undefined ? [...people.map(({ id }) => id), NEW_PERSON] : [owner.id]
  return { ids, only: ids.length === 1 ? ids[0]! : null }
}

/** Whether the person has to get a role: everybody but a member who already has one. */
export function needsRole(person: RosterPerson | undefined): boolean {
  return person === undefined || !person.isInNewsroom || person.roles.length === 0
}

export type AcceptForm = {
  errors: { person?: 'missing'; roles?: 'missing' }
  values: {
    /** A person's ID or `NEW_PERSON`; `null` while nobody is chosen. */
    choice: string | null
    roleIds: string[]
  }
}

export const EMPTY_ACCEPT_FORM: AcceptForm = { errors: {}, values: { choice: null, roleIds: [] } }

export type ReadAcceptForm =
  /** The roster offers something else than the dialog did: the roles stay, nobody is chosen. */
  { form: AcceptForm; kind: 'changed' } | { form: AcceptForm; kind: 'read' }

/**
 * Reads what was sent against what the roster says now. A choice it no longer offers is never
 * read as another one, not even when a single one is left.
 */
export function parseAcceptForm(form: FormData, lookup: RosterLookup): ReadAcceptForm {
  let { ids, only } = acceptChoices(lookup)
  let sentRoles = new Set(form.getAll(ACCEPT_FIELDS.role))
  let roleIds = lookup.roles.map(({ id }) => id).filter((id) => sentRoles.has(id))
  let choice = formText(form, ACCEPT_FIELDS.person) || null
  let seen = new Set(form.getAll(ACCEPT_FIELDS.seen))
  let isAsSeen =
    seen.size === lookup.people.length &&
    lookup.people.every(({ id }) => seen.has(id)) &&
    roleIds.length === sentRoles.size &&
    (choice === null ? only === null : ids.includes(choice))
  if (!isAsSeen) {
    return { form: { errors: {}, values: { choice: null, roleIds } }, kind: 'changed' }
  }

  let errors: AcceptForm['errors'] = {}
  if (choice === null) errors.person = 'missing'
  let isRoleNeeded =
    choice === null
      ? ids.every((id) => needsRole(personOf(lookup, id)))
      : needsRole(personOf(lookup, choice))
  if (roleIds.length === 0 && isRoleNeeded) errors.roles = 'missing'
  return { form: { errors, values: { choice, roleIds } }, kind: 'read' }
}

function personOf({ people }: RosterLookup, id: string): RosterPerson | undefined {
  return people.find((person) => person.id === id)
}
