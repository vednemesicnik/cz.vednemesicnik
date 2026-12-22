import { normalizePersonName } from './normalize-person-name'
import type { Roster } from './roster-schema'

type RosterPerson = Roster['people'][number]

export type SyncedAuthor = {
  id: string
  name: string
  rosterId: string | null
  isInNewsroom: boolean
  newsroomRoleIds: string[]
  /** Never tied to a person: it signs for the association. */
  isAssociation: boolean
  /** Nothing refers to it and it has no account. */
  isDeletable: boolean
  /** Deletable, with no bio and the lowest role: as the sync creates one. */
  isUntouched: boolean
}

export type RosterSyncPlan = {
  creates: RosterPerson[]
  /** Authors gone from the web: an erased person's, or one that gave way. */
  deletedAuthorIds: string[]
  /** An erased person's authors something still holds: kept, but untied. */
  releasedAuthorIds: string[]
  links: { authorId: string; person: RosterPerson }[]
  updates: { authorId: string; person: RosterPerson }[]
  /** On the web but neither on the roster nor removed from it: left alone. */
  missingRosterIds: string[]
}

const groupByName = <TItem extends { name: string }>(items: TItem[]) => {
  const groups = new Map<string, TItem[]>()

  for (const item of items) {
    const name = normalizePersonName(item.name)
    groups.set(name, [...(groups.get(name) ?? []), item])
  }

  return groups
}

const hasSameRoles = (first: string[], second: string[]) =>
  first.length === second.length &&
  first.every((roleId) => second.includes(roleId))

const isUpToDate = (author: SyncedAuthor, person: RosterPerson) =>
  author.name === person.name &&
  author.isInNewsroom === person.isInNewsroom &&
  hasSameRoles(author.newsroomRoleIds, person.roleIds)

/**
 * What the web's authors need to follow the newsroom's roster. The roster's id
 * decides whose author is whose. An author nobody on the roster has yet is
 * matched by its name once, when the name is the only one of its kind among
 * the people and among such authors. An untouched author gives way to one
 * matched so, which is how renaming the right author mends a pair the names
 * missed.
 *
 * @param roster - The validated answer of Publikace.
 * @param authors - Every author of the web.
 * @returns The changes, empty lists when the web is up to date.
 */
export const planRosterSync = (
  roster: Roster,
  authors: SyncedAuthor[],
): RosterSyncPlan => {
  const removedIds = new Set(roster.removedIds)
  const personIds = new Set(roster.people.map((person) => person.id))

  const erased = authors.filter(
    (author) => author.rosterId !== null && removedIds.has(author.rosterId),
  )
  const released = erased.filter((author) => !author.isDeletable)

  const authorByRosterId = new Map(
    authors.map((author) => [author.rosterId, author]),
  )
  const peopleByName = groupByName(roster.people)
  const untiedAuthorsByName = groupByName([
    ...authors.filter(
      (author) => author.rosterId === null && !author.isAssociation,
    ),
    ...released,
  ])

  const findNamesake = (person: RosterPerson) => {
    const name = normalizePersonName(person.name)
    const namesakes = untiedAuthorsByName.get(name) ?? []

    return peopleByName.get(name)?.length === 1 && namesakes.length === 1
      ? namesakes[0]
      : undefined
  }

  const plan: RosterSyncPlan = {
    creates: [],
    deletedAuthorIds: erased
      .filter((author) => author.isDeletable)
      .map((author) => author.id),
    links: [],
    missingRosterIds: authors.flatMap(({ rosterId }) =>
      rosterId === null || personIds.has(rosterId) || removedIds.has(rosterId)
        ? []
        : [rosterId],
    ),
    releasedAuthorIds: released.map((author) => author.id),
    updates: [],
  }

  for (const person of roster.people) {
    const author = authorByRosterId.get(person.id)
    const namesake = findNamesake(person)

    if (author === undefined) {
      if (namesake === undefined) plan.creates.push(person)
      else plan.links.push({ authorId: namesake.id, person })
    } else if (author.isUntouched && namesake !== undefined) {
      plan.deletedAuthorIds.push(author.id)
      plan.links.push({ authorId: namesake.id, person })
    } else if (!isUpToDate(author, person)) {
      plan.updates.push({ authorId: author.id, person })
    }
  }

  return plan
}
