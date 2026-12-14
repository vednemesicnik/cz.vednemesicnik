import type { AccountToken } from '@vednemesicnik/server-kit/app-account/access-token.server.ts'
import type { ReportError } from '@vednemesicnik/server-kit/report.ts'

import { normalizeAddress } from '../domain/public/invitees.ts'
import { matching } from '../domain/people-search.ts'
import type { Directory } from './directory.server.ts'
import { createGoogleGroups } from './google-groups.server.ts'
import { createGooglePeople } from './google-people.server.ts'
import { createGoogleRead } from '../google/google-read.server.ts'

/**
 * The association's directory in Google Workspace, read as the app's account (`architecture.md`
 * § The directory): people from the People API, groups from the Cloud Identity one. A group's
 * membership carries no names, so they come from the list of people, and a member from outside the
 * domain has none.
 */
export function createGoogleDirectory({
  account,
  domain,
  now,
  reportError,
}: {
  account: AccountToken
  /** Without the `@`. */
  domain: string
  now: () => Temporal.Instant
  reportError: ReportError
}): Directory {
  let read = createGoogleRead({ account, area: 'directory', reportError })
  let everybody = createGooglePeople({ domain, now, read, reportError })
  let membersOf = createGoogleGroups({ domain, read })

  return {
    async lookup(emails) {
      let people = await everybody()
      if (people === null) return null
      let found = new Map<string, string | null>()
      for (let email of emails.map(normalizeAddress)) {
        let name = people.get(email)
        if (name !== undefined) found.set(email, name)
      }
      return found
    },

    async members(group, deadline) {
      let [answer, people] = await Promise.all([
        membersOf(normalizeAddress(group), deadline),
        everybody(),
      ])
      if (answer.status !== 'ok') return answer
      return {
        members: answer.emails.map((email) => ({ email, name: people?.get(email) ?? null })),
        name: answer.name,
        status: 'ok',
      }
    },

    async searchPeople(query) {
      let people = await everybody()
      if (people === null) return null
      return matching(
        [...people].map(([email, name]) => ({ email, name })),
        query,
      )
    },
  }
}
