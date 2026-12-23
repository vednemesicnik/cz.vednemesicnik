/**
 * The proposals for the newsroom roster (`16l`, `16t`): a new person, whose address nobody on the
 * roster has, or the return of somebody outside the newsroom who sent something since they left.
 * They are worked out whenever they are read, so a corrected author, a removed article or a changed
 * roster needs nothing put right here.
 */

import { folded } from '@vednemesicnik/server-kit/folded.ts'

import { plainLine } from './public/plain-line.ts'
import { byLastWord, holderOf, isFoundBy, type RosterPerson } from './roster.ts'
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
  /** Names a proposal in an address of the app, which never carries the person's own. */
  id: string
  kinds: ContributionKind[]
  /** `returning`'s on the roster, or the one the last contribution came with. */
  name: string
  /** People on the roster of one of `sentNames` who do not have the address. */
  namesakes: RosterPerson[]
  /** Those of `sentNames` that are not `name`. */
  otherNames: string[]
  /** Whoever outside the newsroom has the address; `null` for a new person. */
  returning: RosterPerson | null
  /** The names the address came with, the last contribution's first. */
  sentNames: string[]
}

/** One name whatever the diacritics, the case, the spaces and the invisible characters. */
export function nameKey(name: string): string {
  return folded(plainLine(name))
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
  let sentNames = [...new Set(contributions.map((one) => plainLine(one.name)))]
  let sentKeys = new Set(sentNames.map(nameKey))
  let isSent = (person: RosterPerson) => sentKeys.has(nameKey(person.name))
  let returning = holderOf(people, email)
  return {
    contributions,
    email,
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

export type SuggestionStep = 'assign' | 'confirm' | 'return'

/**
 * The steps of the card, the one for whom the contribution most likely names first (`16m`). An
 * address somebody has can only bring them back, since nobody else can get it.
 */
export function stepsOf({ namesakes, returning }: Suggestion): SuggestionStep[] {
  if (returning !== null) return ['return']
  return namesakes.length > 0 ? ['assign', 'confirm'] : ['confirm', 'assign']
}

/** Whether the address came only with other names than its owner's has on the roster (`16u`). */
export function isNamedOtherwise({ otherNames, returning, sentNames }: Suggestion): boolean {
  return returning !== null && otherNames.length === sentNames.length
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
function isSuggestionFoundBy({ email, returning, sentNames }: Suggestion, query: string): boolean {
  let names = [...(returning === null ? [] : [returning.name]), ...sentNames]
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
