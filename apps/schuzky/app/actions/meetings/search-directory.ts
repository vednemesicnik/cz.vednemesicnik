import { createAction } from 'remix/router'

import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import { createSuggestedGroups } from '../../directory/suggested-groups.server.ts'
import {
  MAX_SUGGESTED_PEOPLE,
  type MembersAnswer,
  MIN_QUERY,
  normalizeAddress,
  type SuggestionsAnswer,
} from '../../domain/public/invitees.ts'
import { now } from '../../domain/time.ts'
import { routes } from '../../routes.ts'
import { requireOrganiser } from './require-organiser.ts'

function json(body: SuggestionsAnswer | MembersAnswer, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' },
    status,
  })
}

/** The invitee picker's directory (`12b`): its suggestions and the members of a group. */
export function createDirectoryAction({
  directory,
  invitableGroups,
}: {
  directory: Pick<Directory, 'members' | 'searchPeople'>
  invitableGroups: Pick<InvitableGroupStore, 'emails' | 'list' | 'recordName'>
}) {
  let suggestedGroups = createSuggestedGroups({ directory, invitableGroups, now })

  return createAction(routes.meetings.directory, {
    middleware: [requireOrganiser()],
    async handler(context) {
      let params = context.url.searchParams
      let organiser = context.auth.identity.email

      let group = params.get('group')
      if (group !== null) {
        let email = normalizeAddress(group)
        if (!(await invitableGroups.emails()).has(email)) return json({ status: 'unknown-group' })
        let answer = await directory.members(email)
        if (answer.status !== 'ok') return json({ status: answer.status })
        return json({
          members: answer.members.map((member) => ({
            email: normalizeAddress(member.email),
            name: member.name,
          })),
          name: answer.name,
          status: 'ok',
        })
      }

      let query = (params.get('q') ?? '').trim()
      if (query.length < MIN_QUERY) return json({ groups: [], people: [], status: 'ok' })
      let [groups, people] = await Promise.all([
        suggestedGroups(query),
        directory.searchPeople(query),
      ])
      if (people === null) return json({ status: 'unavailable' })
      return json({
        groups,
        people: people
          .filter((person) => normalizeAddress(person.email) !== organiser)
          .slice(0, MAX_SUGGESTED_PEOPLE),
        status: 'ok',
      })
    },
  })
}
