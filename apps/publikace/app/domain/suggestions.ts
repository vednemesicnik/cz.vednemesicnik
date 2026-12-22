/**
 * The proposals for the newsroom roster (`16l`, `16t`): a new person, whose address nobody on the
 * roster has, or the return of somebody outside the newsroom who sent something since they left.
 * They are worked out whenever they are read, so a corrected author, a removed article or a changed
 * roster needs nothing put right here.
 */

import { folded } from '@vednemesicnik/server-kit/folded.ts'

import { byLastWord, isFoundBy, type RosterPerson } from './roster.ts'
import {
  type ContributionKind,
  day,
  type Dismissal,
  rosterEmail,
  type Sender,
  waitingOf,
} from './suggestion-rule.ts'

type ContributionBase = Sender & {
  /** `‹article›-‹the author's position›`, or the batch's ID. */
  id: string
  issueName: string
  /** As typed into the form. */
  name: string
  /** The article's name, or the artworks' article or group. */
  title: string
}

export type Contribution =
  | (ContributionBase & { articleId: string; kind: 'article' })
  | (ContributionBase & {
      /** `null` for artworks sent to a group. */
      articleId: string | null
      count: number
      groupId: string | null
      kind: 'artworks'
      /** Whom the artworks are signed by, each name once, in the artworks' order. */
      signatures: string[]
    })

export type Suggestion = {
  /** Newest first, never empty. */
  contributions: Contribution[]
  /** As the roster keeps addresses. */
  email: string
  /**
   * Who has the address on the roster, all of them outside the newsroom, `returning` first and then
   * by surname; empty for a new person.
   */
  formerHolders: RosterPerson[]
  /** Names a proposal in an address of the app, which never carries the person's own. */
  id: string
  kinds: ContributionKind[]
  /** `returning`'s on the roster, or the one the last contribution came with. */
  name: string
  /** People on the roster of one of `sentNames` who do not have the address. */
  namesakes: RosterPerson[]
  /** Those of `sentNames` that are not `name`. */
  otherNames: string[]
  /**
   * Who likely returns: the only one with the address, or the only one of them whose name a
   * contribution carries. `null` when the editor has to say, and for a new person.
   */
  returning: RosterPerson | null
  /** The names the address came with, the last contribution's first. */
  sentNames: string[]
}

export function plainName(name: string): string {
  return name.normalize('NFC').replace(/\s+/g, ' ').trim()
}

/** One name whatever the diacritics, the case and the spaces. */
export function nameKey(name: string): string {
  return folded(plainName(name))
}

/** One proposal for each address, the last contribution first and one day's by surname. */
export function suggest({
  contributions,
  dismissals,
  people,
}: {
  contributions: readonly Contribution[]
  dismissals: readonly Dismissal[]
  people: readonly RosterPerson[]
}): Suggestion[] {
  let waiting = waitingOf(contributions, dismissals, people)
  let byEmail = Map.groupBy(waiting, ({ email }) => rosterEmail(email))
  return [...byEmail]
    .map(([email, sent]) => toSuggestion(email, sent, people))
    .toSorted(byLastContribution)
}

function byLastContribution(left: Suggestion, right: Suggestion): number {
  return (
    Temporal.PlainDate.compare(day(right.contributions[0]!.at), day(left.contributions[0]!.at)) ||
    byLastWord(left, right)
  )
}

function toSuggestion(
  email: string,
  sent: readonly Contribution[],
  people: readonly RosterPerson[],
): Suggestion {
  let contributions = sent.toSorted((left, right) => Temporal.Instant.compare(right.at, left.at))
  let sentNames = [...new Set(contributions.map((one) => plainName(one.name)))]
  let sentKeys = new Set(sentNames.map(nameKey))
  let isSent = (person: RosterPerson) => sentKeys.has(nameKey(person.name))
  let holders = people.filter((person) => person.emails.includes(email)).toSorted(byLastWord)
  let named = holders.filter(isSent)
  let returning = holders.length === 1 ? holders[0]! : named.length === 1 ? named[0]! : null
  return {
    contributions,
    email,
    formerHolders:
      returning === null
        ? holders
        : [returning, ...holders.filter((person) => person !== returning)],
    id: contributions[0]!.id,
    kinds: (['article', 'artworks'] as const).filter((kind) =>
      contributions.some((one) => one.kind === kind),
    ),
    name: returning?.name ?? sentNames[0]!,
    namesakes: people
      .filter((person) => isSent(person) && !person.emails.includes(email))
      .toSorted(byLastWord),
    otherNames:
      returning === null
        ? sentNames.slice(1)
        : sentNames.filter((name) => nameKey(name) !== nameKey(returning.name)),
    returning,
    sentNames,
  }
}

/** The names a contribution came with that nobody with the address has: a new person's (`16v`). */
export function newNames({ formerHolders, sentNames }: Suggestion): string[] {
  let held = new Set(formerHolders.map((person) => nameKey(person.name)))
  return sentNames.filter((name) => !held.has(nameKey(name)))
}

export type SuggestionStep = 'assign' | 'confirm' | 'return'

/**
 * The steps of the card, the one for whom the contribution most likely names first (`16u`). The
 * address says more than the name, so a return leads, unless the name is only somebody else's on
 * the roster.
 */
export function stepsOf({ formerHolders, namesakes, sentNames }: Suggestion): SuggestionStep[] {
  let rest: SuggestionStep[] = namesakes.length > 0 ? ['assign', 'confirm'] : ['confirm', 'assign']
  if (formerHolders.length === 0) return rest
  let sentKeys = new Set(sentNames.map(nameKey))
  let isHolderNamed = formerHolders.some((person) => sentKeys.has(nameKey(person.name)))
  return isHolderNamed || namesakes.length === 0
    ? ['return', ...rest]
    : ['assign', 'return', 'confirm']
}

/** The proposal the contribution belongs to, whichever of its contributions names it. */
export function suggestionOf(
  suggestions: readonly Suggestion[],
  contributionId: string,
): Suggestion | null {
  return (
    suggestions.find(({ contributions }) =>
      contributions.some(({ id }) => id === contributionId),
    ) ?? null
  )
}

/** Whether the query finds the proposal by one of its names or by its address (`16n`, `16t`). */
function isSuggestionFoundBy(
  { email, formerHolders, sentNames }: Suggestion,
  query: string,
): boolean {
  let names = [...formerHolders.map(({ name }) => name), ...sentNames]
  return isFoundBy({ emails: [email], name: names.join(' '), roles: [] }, query)
}

export type SuggestionsView = {
  /** Whom the query finds, everybody without one; a dismissed one is not counted. */
  count: number
  /** With the one just dismissed at its place (`16r`). */
  shown: { isSettled: boolean; suggestion: Suggestion }[]
}

export function viewSuggestions(
  { settled, waiting }: { settled: Suggestion | null; waiting: readonly Suggestion[] },
  query: string,
): SuggestionsView {
  let found = [...waiting, ...(settled === null ? [] : [settled])]
    .filter((suggestion) => isSuggestionFoundBy(suggestion, query))
    .toSorted(byLastContribution)
    .map((suggestion) => ({ isSettled: suggestion === settled, suggestion }))
  return { count: found.filter(({ isSettled }) => !isSettled).length, shown: found }
}
