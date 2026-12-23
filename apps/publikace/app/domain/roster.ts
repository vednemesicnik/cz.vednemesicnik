/**
 * The newsroom roster (`16a`): who is on it, in what order the list shows them and whom a search
 * finds.
 */

import { folded } from '@vednemesicnik/server-kit/folded.ts'

import { plainLine } from './public/plain-line.ts'

export type RosterRole = {
  id: string
  /** Filled in for whoever sent an article (`16p`); one role at most. */
  isPreselectedForArticles: boolean
  /** One person's role in both genders, `Redaktorka/redaktor`. */
  name: string
  /** The heading the web gives it, `Redakce`. */
  webLabel: string
}

export type RosterPerson = {
  changedAt: Temporal.Instant
  /** `null` where no editor made the last change, or the one who did was erased from the roster. */
  changedBy: { email: string; name: string | null } | null
  /**
   * The last day the person was added, returned or accepted into the newsroom, a member already in it
   * included; `null` where the app recorded none. An answer that they are still in is in its round.
   */
  confirmedOn: Temporal.PlainDate | null
  /** In the order typed, the first one first. */
  emails: string[]
  id: string
  isInNewsroom: boolean
  joinedOn: Temporal.PlainDate | null
  /** The day the app marked the person as outside; `null` in the newsroom and where unknown. */
  leftOn: Temporal.PlainDate | null
  name: string
  /** In the web's order. */
  roles: RosterRole[]
}

/** The name of the role of whoever writes, which an article speaks for. */
export const WRITER_ROLE_NAME = 'Redaktorka/redaktor'

/** One role stands under one name once, whatever its case and diacritics (`17c`). */
export function isSameRoleName(one: string, other: string): boolean {
  return folded(one) === folded(other)
}

const CZECH = new Intl.Collator('cs')

/** The surname, by which the list is in order. */
export function lastWord(name: string): string {
  return name.slice(name.lastIndexOf(' ') + 1)
}

/** By the last word of the name in Czech order, then by the whole name (`16a`). */
export function byLastWord(left: { name: string }, right: { name: string }): number {
  return (
    CZECH.compare(lastWord(left.name), lastWord(right.name)) || CZECH.compare(left.name, right.name)
  )
}

/**
 * Whether the query finds the person: each of its words stands in the name, in an address or in a
 * role, whatever the diacritics and the case (`16c`). The domain, which most of the newsroom
 * shares, counts only for a word with an `@` in it. An empty query finds everybody.
 */
export function isFoundBy(
  person: Pick<RosterPerson, 'emails' | 'name' | 'roles'>,
  query: string,
): boolean {
  let emails = person.emails.map(folded)
  let texts = [
    folded(person.name),
    ...emails.map((email) => email.slice(0, email.indexOf('@'))),
    ...person.roles.map((role) => folded(role.name)),
  ]
  return folded(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => (word.includes('@') ? emails : texts).some((text) => text.includes(word)))
}

/**
 * Whether two names read the same, whatever invisible characters either has, since the roster may
 * hold one saved with them. Diacritics and case tell two names apart.
 */
export function isSameName(one: string, other: string): boolean {
  let visible = (name: string) => plainLine(name.replace(/\p{Default_Ignorable_Code_Point}/gu, ''))
  return visible(one) === visible(other)
}

/** The roster's own rule: one name with one address, or one name with none, stands once. */
export function isSame(
  one: { emails: readonly string[]; name: string },
  other: { emails: readonly string[]; name: string },
): boolean {
  if (!isSameName(one.name, other.name)) return false
  return sharedEmail(one, other) !== null || (one.emails.length === 0 && other.emails.length === 0)
}

export function sharedEmail(
  one: { emails: readonly string[] },
  other: { emails: readonly string[] },
): string | null {
  return one.emails.find((email) => other.emails.includes(email)) ?? null
}

/** A person's state: the list's filter, `?state=former` for the second. */
export type RosterState = 'former' | 'newsroom'

/** What the list can show: the people in one state, or the proposals (`16l`). */
export type RosterFilter = RosterState | 'suggested'

export function stateOf(person: Pick<RosterPerson, 'isInNewsroom'>): RosterState {
  return person.isInNewsroom ? 'newsroom' : 'former'
}

/** Whether the web's page of the newsroom shows the person: in it, under each of their roles. */
export function isOnWeb(person: Pick<RosterPerson, 'isInNewsroom' | 'roles'>): boolean {
  return person.isInNewsroom && person.roles.length > 0
}

/** How many people one page of the list shows, in every filter and search (`16a`). */
export const ROSTER_PAGE_SIZE = 20

export type RosterView = {
  /** Whom the query finds in each filter, everybody without one. */
  counts: Record<RosterState, number>
  /** The page shown, the last one where the page asked for is gone (`16y`). */
  page: number
  /** How many pages the filter and the search have, one at least. */
  pages: number
  /** The people of the page. */
  shown: RosterPerson[]
}

/** The list's own order, in which two namesakes keep their places whatever changes around them. */
export function byPlace(
  left: Pick<RosterPerson, 'id' | 'name'>,
  right: Pick<RosterPerson, 'id' | 'name'>,
): number {
  return byLastWord(left, right) || (left.id < right.id ? -1 : Number(left.id > right.id))
}

/** Everybody one filter and one search show, on whichever page, with nobody for the proposals. */
export function listedPeople(
  people: readonly RosterPerson[],
  { query, state }: { query: string; state: RosterFilter },
): RosterPerson[] {
  return people
    .filter((person) => stateOf(person) === state && isFoundBy(person, query))
    .toSorted(byPlace)
}

/** One page of the list as one filter and one search show it. */
export function viewRoster(
  people: readonly RosterPerson[],
  { page: asked, query, state }: { page: number; query: string; state: RosterFilter },
): RosterView {
  let listed = listedPeople(people, { query, state })
  let pages = Math.max(1, Math.ceil(listed.length / ROSTER_PAGE_SIZE))
  let page = Math.min(asked, pages)
  let found = people.filter((person) => isFoundBy(person, query))
  return {
    counts: {
      former: found.filter((person) => !person.isInNewsroom).length,
      newsroom: found.filter((person) => person.isInNewsroom).length,
    },
    page,
    pages,
    shown: listed.slice((page - 1) * ROSTER_PAGE_SIZE, page * ROSTER_PAGE_SIZE),
  }
}
