/**
 * The proposals for the newsroom roster (`16l`): who sent an article or artworks lately from an
 * address nobody on the roster has. They are worked out whenever they are read, so a corrected
 * author, a removed article or a changed roster needs nothing put right here.
 */

import { folded } from '@vednemesicnik/server-kit/folded.ts'
import { inPrague } from '@vednemesicnik/server-kit/prague-time.ts'

import { byLastWord, isFoundBy, type RosterPerson } from './roster.ts'

/** What somebody sent. A dismissal holds for one of the two. */
export type ContributionKind = 'article' | 'artworks'

type ContributionBase = {
  at: Temporal.Instant
  /** As typed into the form. */
  email: string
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

/** What decides whether a contribution proposes its sender. */
export type Sender = Pick<Contribution, 'email' | 'kind'>

export type Dismissal = {
  at: Temporal.Instant
  email: string
  kind: ContributionKind
}

export type Suggestion = {
  /** Newest first, never empty. */
  contributions: Contribution[]
  /** As the roster keeps addresses. */
  email: string
  /** Names a proposal in an address of the app, which never carries the person's own. */
  id: string
  kinds: ContributionKind[]
  /** By the last contribution. */
  name: string
  /** People on the roster of one of these names, whatever the diacritics and the case. */
  namesakes: RosterPerson[]
  /** The other names the address came with. */
  otherNames: string[]
}

/** How long a contribution proposes its sender, and how long a dismissal holds. */
const KEPT_FOR = Temporal.Duration.from({ months: 12 })

/** The moment since which a contribution and a dismissal count; calendar months, in UTC. */
export function suggestedSince(now: Temporal.Instant): Temporal.Instant {
  return now.toZonedDateTimeISO('UTC').subtract(KEPT_FOR).toInstant()
}

/** An address as the roster keeps it. */
export function rosterEmail(email: string): string {
  return email.normalize('NFC').trim().toLowerCase()
}

function plainName(name: string): string {
  return name.normalize('NFC').replace(/\s+/g, ' ').trim()
}

function day(at: Temporal.Instant): Temporal.PlainDate {
  return inPrague(at).toPlainDate()
}

/** Those whose address nobody on the roster has and nobody dismissed for what they sent. */
function waitingOf<Sent extends Sender>(
  sent: readonly Sent[],
  dismissals: readonly Dismissal[],
  rosterEmails: readonly string[],
): Sent[] {
  let known = new Set(rosterEmails)
  let dismissed = new Set(dismissals.map(({ email, kind }) => `${kind} ${email}`))
  return sent.filter((one) => {
    let email = rosterEmail(one.email)
    return !known.has(email) && !dismissed.has(`${one.kind} ${email}`)
  })
}

/** How many proposals `suggest` would give, without what a card shows. */
export function countSuggestions({
  dismissals,
  rosterEmails,
  senders,
}: {
  dismissals: readonly Dismissal[]
  rosterEmails: readonly string[]
  senders: readonly Sender[]
}): number {
  let waiting = waitingOf(senders, dismissals, rosterEmails)
  return new Set(waiting.map(({ email }) => rosterEmail(email))).size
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
  let rosterEmails = people.flatMap(({ emails }) => emails)
  let waiting = waitingOf(contributions, dismissals, rosterEmails)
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
  let [name, ...otherNames] = [...new Set(contributions.map((one) => plainName(one.name)))]
  let names = new Set([name!, ...otherNames].map(folded))
  return {
    contributions,
    email,
    id: contributions[0]!.id,
    kinds: (['article', 'artworks'] as const).filter((kind) =>
      contributions.some((one) => one.kind === kind),
    ),
    name: name!,
    namesakes: people
      .filter((person) => names.has(folded(plainName(person.name))))
      .toSorted(byLastWord),
    otherNames,
  }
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

/** Whether the query finds the proposal by one of its names or by its address (`16n`). */
function isSuggestionFoundBy({ email, name, otherNames }: Suggestion, query: string): boolean {
  return isFoundBy({ emails: [email], name: [name, ...otherNames].join(' '), roles: [] }, query)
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
