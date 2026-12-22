import { normalizePersonName } from './normalize-person-name'
import type { Roster } from './roster-schema'

type RosterPerson = Roster['people'][number]

export type SyncedAuthor = {
  id: string
  name: string
  createdAt: Date
  /** When the erasure of the person it belonged to untied it. */
  rosterReleasedAt: Date | null
  rosterId: string | null
  isInNewsroom: boolean
  newsroomRoleIds: string[]
  /** Only addresses on the association's domain have one, so it is no guest. */
  hasAccount: boolean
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
  /** Whose authors are left alone: neither on the roster nor removed from it. */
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
 * Whether an untied author is the person's own rather than a namesake's: it
 * was free when the sync made the empty one, or it came with an account since.
 * An erasure and a return in one run give both the same time.
 */
const canReplace = (original: SyncedAuthor, untouched: SyncedAuthor) =>
  original.rosterReleasedAt === null
    ? original.hasAccount || original.createdAt <= untouched.createdAt
    : original.rosterReleasedAt <= untouched.createdAt

/**
 * What the web's authors need to follow the newsroom's roster. The roster's id
 * decides whose author is whose. A person without an author gets the one nobody
 * on the roster has, by the name, when the name is the only one of its kind
 * among the people and among such authors. The author of somebody missing from
 * the roster counts too: after Publikace is restored from a backup, a person
 * added again has a new id.
 *
 * An untouched author gives way to an untied one matched so, which is how
 * renaming the right author mends a pair the names missed. A guest added since,
 * or an author an erasure untied since, is somebody else's.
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
  const missing = authors.filter(
    ({ rosterId }) =>
      rosterId !== null &&
      !personIds.has(rosterId) &&
      !removedIds.has(rosterId),
  )
  const untied = authors.filter(
    (author) => author.rosterId === null && !author.isAssociation,
  )

  const authorByRosterId = new Map(
    authors.map((author) => [author.rosterId, author]),
  )
  const peopleByName = groupByName(roster.people)
  const untiedByName = groupByName(untied)
  const unclaimedByName = groupByName([...untied, ...released, ...missing])

  const findNamesake = (
    person: RosterPerson,
    authorsByName: Map<string, SyncedAuthor[]>,
  ) => {
    const name = normalizePersonName(person.name)
    const namesakes = authorsByName.get(name) ?? []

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
    missingRosterIds: [],
    releasedAuthorIds: released.map((author) => author.id),
    updates: [],
  }

  for (const person of roster.people) {
    const author = authorByRosterId.get(person.id)

    if (author === undefined) {
      const namesake = findNamesake(person, unclaimedByName)

      if (namesake === undefined) plan.creates.push(person)
      else plan.links.push({ authorId: namesake.id, person })
      continue
    }

    const original = author.isUntouched
      ? findNamesake(person, untiedByName)
      : undefined

    if (original !== undefined && canReplace(original, author)) {
      plan.deletedAuthorIds.push(author.id)
      plan.links.push({ authorId: original.id, person })
    } else if (!isUpToDate(author, person)) {
      plan.updates.push({ authorId: author.id, person })
    }
  }

  const linkedAuthorIds = new Set(plan.links.map((link) => link.authorId))
  plan.missingRosterIds = missing.flatMap(({ id, rosterId }) =>
    rosterId === null || linkedAuthorIds.has(id) ? [] : [rosterId],
  )

  return plan
}
