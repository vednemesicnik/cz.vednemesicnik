import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import type {
  Acceptance,
  EarlierAcceptance,
  RosterLookup,
  RosterPerson,
  RosterRole,
} from '../domain/roster.ts'

/*
 * Publikace's answers read under their contract (`docs/architecture.md` § The roster). One field
 * outside it makes the whole answer unreadable, since the decision it is for cannot be taken back.
 */

/** What an acceptance ended in, by an answer that settles it. */
export type AcceptAnswer =
  | { acceptance: Acceptance; isRepeated: boolean; kind: 'accepted' }
  /** Somebody else matches than the caller was shown: nothing was written. */
  | { kind: 'changed' }
  /** The enrolment was accepted before and its person erased since. */
  | { kind: 'erased' }

type Fields = Record<string, unknown>

function fieldsOf(value: unknown): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('not an object')
  }
  return value as Fields
}

function text(value: unknown): string {
  if (typeof value !== 'string' || value === '') throw new TypeError('not a text')
  return value
}

function isTrue(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new TypeError('not a boolean')
  return value
}

function rowId(value: unknown): string {
  let id = text(value)
  if (!isRowId(id)) throw new TypeError('not an ID')
  return id
}

function list<Item>(value: unknown, read: (item: unknown) => Item): Item[] {
  if (!Array.isArray(value)) throw new TypeError('not a list')
  return value.map(read)
}

function oneOf<Word extends string>(value: unknown, words: readonly Word[]): Word {
  let word = words.find((each) => each === value)
  if (word === undefined) throw new TypeError('not a known word')
  return word
}

function day(value: unknown): Temporal.PlainDate | null {
  return value === null ? null : Temporal.PlainDate.from(text(value))
}

function acceptanceOf(value: unknown): Acceptance {
  let { name, outcome, roles } = fieldsOf(value)
  return {
    name: text(name),
    outcome: oneOf(outcome, ['member', 'new', 'returned']),
    roles: list(roles, text),
  }
}

function earlierOf(value: unknown): EarlierAcceptance | null {
  if (value === null) return null
  let { acceptance, kind } = fieldsOf(value)
  return oneOf(kind, ['accepted', 'erased']) === 'erased'
    ? { kind: 'erased' }
    : { acceptance: acceptanceOf(acceptance), kind: 'accepted' }
}

function personOf(value: unknown): RosterPerson {
  let { emails, id, isInNewsroom, joinedOn, leftOn, match, name, roles } = fieldsOf(value)
  return {
    emails: list(emails, text),
    id: rowId(id),
    isInNewsroom: isTrue(isInNewsroom),
    joinedOn: day(joinedOn),
    leftOn: day(leftOn),
    match: oneOf(match, ['both', 'email', 'name']),
    name: text(name),
    roles: list(roles, text),
  }
}

function roleOf(value: unknown): RosterRole {
  let { id, name } = fieldsOf(value)
  return { id: rowId(id), name: text(name) }
}

/** `null` for an answer outside the contract. */
function readUnder<Answer>(body: string, read: (fields: Fields) => Answer): Answer | null {
  try {
    return read(fieldsOf(JSON.parse(body)))
  } catch {
    return null
  }
}

export function readLookupAnswer(body: string): RosterLookup | null {
  return readUnder(body, ({ earlier, people, roles }) => ({
    earlier: earlierOf(earlier),
    people: list(people, personOf),
    roles: list(roles, roleOf),
  }))
}

export function readAcceptAnswer(body: string): AcceptAnswer | null {
  return readUnder(body, ({ acceptance, isRepeated, kind }): AcceptAnswer => {
    let read = oneOf(kind, ['accepted', 'changed', 'erased'])
    return read === 'accepted'
      ? { acceptance: acceptanceOf(acceptance), isRepeated: isTrue(isRepeated), kind: read }
      : { kind: read }
  })
}
