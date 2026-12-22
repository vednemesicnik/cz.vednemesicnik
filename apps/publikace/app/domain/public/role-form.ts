/**
 * The form of a role (`17c`): its rules, checked the same in the browser and on the server, and its
 * words. Under `public/`, so the browser may load it, and free of anything it could not.
 */

import { tied } from '@vednemesicnik/ui/public/typography.ts'

/** As long as a person's name on the roster can be. */
export const MAX_ROLE_TEXT_LENGTH = 100

/** What the form sent, as typed. */
export type RoleInput = { name: string; webLabel: string }

/** A role as the roster keeps it: neither value empty, with no space to spare. */
export type CheckedRole = { name: string; webLabel: string }

export type RoleFieldKey = 'name' | 'web-label'

export type RoleFieldError = { key: RoleFieldKey; message: string }

export type RoleCheck = { ok: true; role: CheckedRole } | { errors: RoleFieldError[]; ok: false }

export const ROLE_FIELD_LABELS: Record<RoleFieldKey, string> = {
  name: 'Název role',
  'web-label': tied`Označení na webu`,
}
export const ROLE_FIELD_HINTS: Record<RoleFieldKey, string> = {
  name: tied`V ženském i mužském tvaru, třeba Redaktorka/redaktor. Tak se role jmenuje v aplikacích.`,
  'web-label': tied`Nadpis oddílu na stránce redakce, třeba Redakce.`,
}

const EMPTY_MESSAGES: Record<RoleFieldKey, string> = {
  name: 'Vyplňte název role.',
  'web-label': tied`Vyplňte označení na webu.`,
}
const LONG_MESSAGES: Record<RoleFieldKey, string> = {
  name: tied`Zkraťte název na nejvýš 100 znaků.`,
  'web-label': tied`Zkraťte označení na nejvýš 100 znaků.`,
}

export function sameNameError(name: string): RoleFieldError {
  return { key: 'name', message: tied`Zadejte jiný název. Role ${name} už v seznamu je.` }
}

function normalized(value: string): string {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim()
}

/** The form's rules; that no other role has the name only the roster can tell. */
export function checkRole(input: RoleInput): RoleCheck {
  let role = { name: normalized(input.name), webLabel: normalized(input.webLabel) }
  let values: [RoleFieldKey, string][] = [
    ['name', role.name],
    ['web-label', role.webLabel],
  ]
  let errors = values.flatMap(([key, value]) => {
    if (value === '') return [{ key, message: EMPTY_MESSAGES[key] }]
    return [...value].length > MAX_ROLE_TEXT_LENGTH ? [{ key, message: LONG_MESSAGES[key] }] : []
  })
  return errors.length > 0 ? { errors, ok: false } : { ok: true, role }
}
