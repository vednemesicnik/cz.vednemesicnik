/**
 * The form of a person on the newsroom roster (`16e`, `16f`): its rules (`16g`), checked the same
 * in the browser and on the server, and its words. Under `public/`, so the browser may load it,
 * and free of anything it could not.
 */

import { tied } from '@vednemesicnik/ui/public/typography.ts'
import { INVALID_EMAIL_MESSAGE, MISSING_AT_MESSAGE } from './article-form.ts'

/** The web keeps an author's name to the same length. */
export const MAX_PERSON_NAME_LENGTH = 100

/** What the form sent: every value as typed, an address for each of its fields. */
export type PersonInput = {
  emails: readonly string[]
  joinedOn: string
  name: string
  roleIds: readonly string[]
}

/** A person as the roster keeps them; `joinedOn` is a day (`2026-12-21`), `null` for unknown. */
export type CheckedPerson = {
  emails: string[]
  joinedOn: string | null
  name: string
  roleIds: string[]
}

/** Where an error belongs; an address by its field's number from 1. */
export type PersonFieldKey = 'joined-on' | 'name' | 'roles' | `email-${number}`

export type PersonFieldError = { key: PersonFieldKey; message: string }

export type PersonCheck =
  | { ok: true; person: CheckedPerson }
  | { errors: PersonFieldError[]; ok: false }

export const NAME_LABEL = 'Jméno'
export const ROLES_LEGEND = 'Role'
export const EMAILS_LEGEND = 'E-maily'
export const JOINED_ON_LABEL = tied`V redakci od`
export const ADD_EMAIL_LABEL = 'Přidat e-mail'
export const REMOVE_EMAIL_LABEL = 'Odebrat'
export const PREFILLED_DATE_HINT = 'Pokud datum neznáte, smažte ho.'
export const EMPTY_DATE_HINT = 'Pokud datum neznáte, nechte pole prázdné.'

export const EMPTY_PERSON_NAME_MESSAGE = 'Vyplňte jméno.'
export const LONG_PERSON_NAME_MESSAGE = 'Zkraťte jméno na nejvýš 100 znaků.'
export const NO_ROLE_MESSAGE = 'Vyberte aspoň jednu roli.'
export const INVALID_DATE_MESSAGE = 'Zadejte platné datum.'
export const FUTURE_DATE_MESSAGE = 'Zadejte dnešní nebo dřívější datum.'

/** `E-mail` for the only field, `E-mail 2` among more. */
export function emailLabel(number: number, count: number): string {
  return count > 1 ? `E-mail ${number}` : 'E-mail'
}

export function removeEmailName(number: number): string {
  return `Odebrat e-mail ${number}`
}

export function repeatedEmailMessage(first: number): string {
  return tied`Zadejte každou adresu jen jednou. Tuhle už máte v poli E-mail ${first}.`
}

/** The label of the field an error points at, for the summary's links. */
export function personFieldLabel(key: PersonFieldKey, emailCount: number): string {
  if (key === 'name') return NAME_LABEL
  if (key === 'roles') return ROLES_LEGEND
  if (key === 'joined-on') return JOINED_ON_LABEL
  return emailLabel(Number(key.slice('email-'.length)), emailCount)
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The message of an address that cannot be kept, `null` for one that can. */
export function rosterEmailMessage(email: string): string | null {
  if (!email.includes('@')) return MISSING_AT_MESSAGE
  if (!EMAIL_SHAPE.test(email) || email.length > 254) return INVALID_EMAIL_MESSAGE
  return null
}

/* `Date` rather than `Temporal`, which the browsers the app supports do not all have. */
function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  let date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/**
 * The form's rules (`16g`). An empty address field is left out without an error, and the others
 * keep their fields' numbers.
 *
 * @param today - The day in Prague, `2026-12-21`, the last one a person can have joined on.
 */
export function checkPerson(input: PersonInput, today: string): PersonCheck {
  let errors: PersonFieldError[] = []

  let name = input.name.normalize('NFC').replace(/\s+/g, ' ').trim()
  if (name === '') errors.push({ key: 'name', message: EMPTY_PERSON_NAME_MESSAGE })
  else if ([...name].length > MAX_PERSON_NAME_LENGTH) {
    errors.push({ key: 'name', message: LONG_PERSON_NAME_MESSAGE })
  }

  let roleIds = [...new Set(input.roleIds)]
  if (roleIds.length === 0) errors.push({ key: 'roles', message: NO_ROLE_MESSAGE })

  let numbers = new Map<string, number>()
  input.emails.forEach((value, index) => {
    let email = value.normalize('NFC').trim().toLowerCase()
    if (email === '') return
    let number = index + 1
    let first = numbers.get(email)
    let message =
      rosterEmailMessage(email) ?? (first === undefined ? null : repeatedEmailMessage(first))
    if (message !== null) errors.push({ key: `email-${number}`, message })
    else numbers.set(email, number)
  })

  let joinedOn = input.joinedOn.trim()
  if (joinedOn !== '') {
    if (!isDay(joinedOn)) errors.push({ key: 'joined-on', message: INVALID_DATE_MESSAGE })
    else if (joinedOn > today) errors.push({ key: 'joined-on', message: FUTURE_DATE_MESSAGE })
  }

  if (errors.length > 0) return { errors, ok: false }
  return {
    ok: true,
    person: {
      emails: [...numbers.keys()],
      joinedOn: joinedOn === '' ? null : joinedOn,
      name,
      roleIds,
    },
  }
}

/** Somebody of the same name already on the roster: with the same address, or neither has any. */
export type SamePerson = { email: string | null; isInNewsroom: boolean; name: string }

/**
 * The error of a person the roster already has (`16g`), at the address both have, or at the first
 * one when neither has any.
 */
export function samePersonError(same: SamePerson, emails: readonly string[]): PersonFieldError {
  let index = emails.findIndex((value) => value.trim().toLowerCase() === same.email)
  return { key: `email-${Math.max(index, 0) + 1}`, message: samePersonMessage(same) }
}

function samePersonMessage({ email, isInNewsroom, name }: SamePerson): string {
  let place = isInNewsroom
    ? tied`pod V redakci.`
    : tied`pod Mimo redakci. Pokud se člověk vrací, zvolte Vrátit do redakce.`
  return email === null
    ? tied`Doplňte e-mail, pokud jde o jiného člověka. ${name} bez e-mailu už v soupisce je ${place}`
    : tied`Vyhledejte v soupisce jméno ${name}. Se stejnou adresou už je ${place}`
}
