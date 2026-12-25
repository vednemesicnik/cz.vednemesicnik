import { isEmailShaped } from '@vednemesicnik/ui/public/email-shape.ts'

import { isAppAccount } from '../domain/app-accounts.ts'
import { isOnDomainOf, normalizeAddress } from '../domain/public/invitees.ts'
import { recordIn, recordsIn, textIn } from '@vednemesicnik/server-kit/google/google-json.ts'
import type { ReadGoogle } from '../google/google-read.server.ts'

const API = 'https://cloudidentity.googleapis.com/v1'

/** How long one group may take together with everything nested in it. */
const EXPANSION_TIMEOUT_MS = 10_000

/** A group's members by their addresses, or why they are not known. */
export type GroupAddresses =
  | { emails: string[]; name: string | null; status: 'ok' }
  | { closedGroup: string | null; status: 'unknown-group' }
  | { status: 'unavailable' }

/** One group as Google holds it: who is in it directly. */
type DirectMembers =
  | { groups: string[]; people: string[]; status: 'ok' }
  /** Not there, or its members are not for everybody on the domain. */
  | { status: 'closed' }
  | { status: 'unavailable' }

/* Members nobody could invite, so the group is whole without them. */
const NOT_PEOPLE = new Set(['CBCM_BROWSER', 'CHROME_OS_DEVICE', 'SERVICE_ACCOUNT', 'SHARED_DRIVE'])

/* What a group's address may be made of; Google calls a question about any other malformed. */
const GROUP_ADDRESS = /^[a-z0-9._'+-]+@[a-z0-9.-]+$/

/**
 * A group's members, with every group nested in it expanded, read as the app's account. Everybody
 * comes once, and groups nested in a circle are read once each.
 *
 * A group is known whole or not at all: one whose members the domain may not see, one with such a
 * group nested in it, and one with a member that is neither a person nor a group with an address,
 * such as the whole domain, are all `unknown-group`.
 */
export function createGoogleGroups({
  domain,
  read,
  timeoutMs = EXPANSION_TIMEOUT_MS,
}: {
  /** Without the `@`. */
  domain: string
  read: ReadGoogle
  timeoutMs?: number
}): (group: string, deadline?: AbortSignal) => Promise<GroupAddresses> {
  /** The group's name in the API, such as `groups/01abc`, which every other question is asked by. */
  async function resourceOf(
    email: string,
    signal: AbortSignal,
  ): Promise<{ resource: string; status: 'ok' } | { status: 'closed' | 'unavailable' }> {
    if (!GROUP_ADDRESS.test(email)) return { status: 'closed' }
    let url = new URL(`${API}/groups:lookup`)
    url.searchParams.set('groupKey.id', email)
    let answer = await read('the lookup of a group', url, signal)
    if (answer.status === 'hidden') return { status: 'closed' }
    if (answer.status !== 'ok') return { status: 'unavailable' }
    let resource = textIn(answer.body['name'])
    return resource !== null && /^groups\/[\w-]+$/.test(resource)
      ? { resource, status: 'ok' }
      : { status: 'unavailable' }
  }

  async function nameOf(resource: string, signal: AbortSignal): Promise<string | null> {
    let answer = await read('the name of a group', new URL(`${API}/${resource}`), signal)
    return answer.status === 'ok' ? textIn(answer.body['displayName']) : null
  }

  async function directMembers(resource: string, signal: AbortSignal): Promise<DirectMembers> {
    let groups: string[] = []
    let people: string[] = []
    let page: string | null = null
    do {
      let url = new URL(`${API}/${resource}/memberships`)
      // Only the full view says what a member is.
      url.searchParams.set('view', 'FULL')
      url.searchParams.set('pageSize', '500')
      if (page !== null) url.searchParams.set('pageToken', page)

      let answer = await read('the members of a group', url, signal)
      if (answer.status === 'hidden') return { status: 'closed' }
      if (answer.status !== 'ok') return { status: 'unavailable' }
      for (let member of recordsIn(answer.body['memberships'])) {
        let kind = textIn(member['type'])
        if (kind !== null && NOT_PEOPLE.has(kind)) continue
        let email = normalizeAddress(textIn(recordIn(member['preferredMemberKey'])['id']) ?? '')
        if (!isEmailShaped(email)) return { status: 'closed' }
        if (kind === 'GROUP') groups.push(email)
        // A person on the domain comes as `USER`, one outside it as `OTHER`.
        else if (kind === 'USER' || (kind === 'OTHER' && !isOnDomainOf(email, domain))) {
          people.push(email)
        } else return { status: 'closed' }
      }
      page = textIn(answer.body['nextPageToken'])
    } while (page !== null)
    return { groups, people, status: 'ok' }
  }

  return async (group, deadline) => {
    let ownTime = AbortSignal.timeout(timeoutMs)
    let signal = deadline === undefined ? ownTime : AbortSignal.any([ownTime, deadline])
    let name: string | null = null
    let emails = new Set<string>()
    let waiting = [group]
    let seen = new Set(waiting)

    for (let email of waiting) {
      let isNested = email !== group
      let unknown: GroupAddresses = {
        closedGroup: isNested ? email : null,
        status: 'unknown-group',
      }

      let found = await resourceOf(email, signal)
      if (found.status === 'closed') return unknown
      if (found.status !== 'ok') return { status: 'unavailable' }

      let [ownName, direct] = await Promise.all([
        isNested ? null : nameOf(found.resource, signal),
        directMembers(found.resource, signal),
      ])
      if (direct.status === 'closed') return unknown
      if (direct.status === 'unavailable') return { status: 'unavailable' }

      if (!isNested) name = ownName
      for (let person of direct.people) if (!isAppAccount(person, domain)) emails.add(person)
      for (let nested of direct.groups) {
        if (seen.has(nested)) continue
        seen.add(nested)
        waiting.push(nested)
      }
    }
    return { emails: [...emails], name, status: 'ok' }
  }
}
