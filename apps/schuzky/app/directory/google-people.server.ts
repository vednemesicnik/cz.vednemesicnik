import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { isAppAccount } from '../domain/app-accounts.ts'
import { isOnDomainOf, normalizeAddress } from '../domain/public/invitees.ts'
import type { DirectoryPerson } from './directory.server.ts'
import { recordIn, recordsIn, textIn } from '@vednemesicnik/server-kit/google/google-json.ts'
import type { ReadGoogle } from '../google/google-read.server.ts'

const PEOPLE_ENDPOINT = 'https://people.googleapis.com/v1/people:listDirectoryPeople'

/** How long the list is kept in memory (`security.md` § Directory). */
export const PEOPLE_KEPT = Temporal.Duration.from({ minutes: 10 })

/** How long nobody asks after a failure, so a silent Google does not slow every page. */
export const PEOPLE_PAUSE = Temporal.Duration.from({ seconds: 60 })

/** How long the whole list may take, however many pages it has. */
const LIST_TIMEOUT_MS = 10_000

/** The names of everybody on the domain by their address, without the apps' own accounts. */
export type People = ReadonlyMap<string, string | null>

/** The value Google marks as the person's main one, or the first. */
function primary(values: Record<string, unknown>[]): Record<string, unknown> {
  let marked = (mark: string) => values.find((value) => recordIn(value['metadata'])[mark] === true)
  return marked('primary') ?? marked('sourcePrimary') ?? values[0] ?? {}
}

/**
 * A person as the directory lists them. Only the main address counts: an alias signs nobody in, so
 * an invitation to it could not be voted through.
 */
function readPerson(record: Record<string, unknown>): DirectoryPerson | null {
  let email = textIn(primary(recordsIn(record['emailAddresses']))['value'])
  if (email === null) return null
  return {
    email: normalizeAddress(email),
    name: textIn(primary(recordsIn(record['names']))['displayName']),
  }
}

/**
 * Everybody on the domain, read whole and kept in memory, so a search matches names without their
 * diacritics, which Google's own search does not promise, and checking a form's addresses asks
 * Google once. Callers at once share one read; `null` is a directory that did not answer.
 *
 * An empty list is no answer either: the account it is read with is in it, so nobody at all means
 * that Contact sharing is off. That and a list Google hides want somebody's hand, so both are
 * reported.
 */
export function createGooglePeople({
  domain,
  now,
  read,
  reportError,
}: {
  /** Without the `@`. */
  domain: string
  now: () => Temporal.Instant
  read: ReadGoogle
  reportError: ReportError
}): () => Promise<People | null> {
  let kept: { people: People | null; until: Temporal.Instant } | null = null
  let inFlight: Promise<People | null> | null = null

  function keep(people: People | null): People | null {
    kept = { people, until: now().add(people === null ? PEOPLE_PAUSE : PEOPLE_KEPT) }
    return people
  }

  function refusedToAll(problem: string): null {
    console.error(`[directory] ${problem}`)
    reportError(new Error(problem), 'directory')
    keep(null)
    return null
  }

  async function list(): Promise<People | null> {
    let signal = AbortSignal.timeout(LIST_TIMEOUT_MS)
    let people = new Map<string, string | null>()
    let isAnybodyListed = false
    let page: string | null = null
    do {
      let url = new URL(PEOPLE_ENDPOINT)
      url.searchParams.set('readMask', 'names,emailAddresses')
      url.searchParams.set('sources', 'DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE')
      url.searchParams.set('pageSize', '1000')
      if (page !== null) url.searchParams.set('pageToken', page)

      let answer = await read('the list of people', url, signal)
      // Not kept, so the directory answers as soon as an administrator connects the account.
      if (answer.status === 'no-account') return null
      if (answer.status === 'hidden') return refusedToAll('Google hides the list of people')
      if (answer.status !== 'ok') return keep(null)
      for (let record of recordsIn(answer.body['people'])) {
        isAnybodyListed = true
        let person = readPerson(record)
        if (person === null || !isOnDomainOf(person.email, domain)) continue
        if (!isAppAccount(person.email, domain)) people.set(person.email, person.name)
      }
      page = textIn(answer.body['nextPageToken'])
    } while (page !== null)

    if (isAnybodyListed) return keep(people)
    return refusedToAll('Google listed nobody: Contact sharing is off')
  }

  return async () => {
    if (kept !== null && Temporal.Instant.compare(now(), kept.until) < 0) return kept.people
    inFlight ??= list().finally(() => {
      inFlight = null
    })
    return inFlight
  }
}
