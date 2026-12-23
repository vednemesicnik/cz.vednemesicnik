import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type { RosterEditor } from '../../../data/roster-people.server.ts'
import type { Enrolment } from '../../../data/enrolments.server.ts'
import { emailShapeMessage } from '../../../domain/public/email-address.ts'
import { plainText } from '../../../domain/public/plain-text.ts'
import { MAX_PERSON_NAME_LENGTH } from '../../../domain/public/roster-form.ts'
import { rosterEmail } from '../../../domain/suggestion-rule.ts'

/** What Žádosti sends about an enrolment, read out of the signed payload field by field. */

export type AcceptQuestion = Enrolment & {
  acceptedBy: RosterEditor
  personId: string | null
  roleIds: string[]
  seenPersonIds: string[]
}

function readObject(payload: string): Record<string, unknown> | null {
  let value: unknown
  try {
    value = JSON.parse(payload)
  } catch {
    return null
  }
  return isObject(value) ? value : null
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  let name = plainText(value)
  return name !== '' && [...name].length <= MAX_PERSON_NAME_LENGTH ? name : null
}

function readEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  let email = rosterEmail(value)
  return emailShapeMessage(email) === null ? email : null
}

/** The IDs, each once. */
function readIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((id): id is string => isRowId(id))) return null
  return [...new Set(value)]
}

function readEnrolment({ email, name, requestId }: Record<string, unknown>): Enrolment | null {
  let readableEmail = readEmail(email)
  let readableName = readName(name)
  if (readableEmail === null || readableName === null || !isRowId(requestId)) return null
  return { email: readableEmail, name: readableName, requestId }
}

function readEditor(value: unknown): RosterEditor | null {
  if (!isObject(value)) return null
  let email = readEmail(value.email)
  if (email === null) return null
  if (value.name === null) return { email, name: null }
  let name = readName(value.name)
  return name === null ? null : { email, name }
}

export function parseLookupQuestion(payload: string): Enrolment | null {
  let fields = readObject(payload)
  return fields === null ? null : readEnrolment(fields)
}

export function parseAcceptQuestion(payload: string): AcceptQuestion | null {
  let fields = readObject(payload)
  if (fields === null) return null
  let enrolment = readEnrolment(fields)
  let acceptedBy = readEditor(fields.acceptedBy)
  let roleIds = readIds(fields.roleIds)
  let seenPersonIds = readIds(fields.seenPersonIds)
  let { personId } = fields
  if (enrolment === null || acceptedBy === null || roleIds === null || seenPersonIds === null) {
    return null
  }
  if (personId !== null && !(isRowId(personId) && seenPersonIds.includes(personId))) return null
  return { ...enrolment, acceptedBy, personId, roleIds, seenPersonIds }
}
