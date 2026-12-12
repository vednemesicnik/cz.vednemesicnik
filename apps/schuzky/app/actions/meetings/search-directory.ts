import { createAction } from 'remix/router'

import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import {
  MAX_SUGGESTED_PEOPLE,
  type MembersAnswer,
  MIN_QUERY,
  normalizeAddress,
  type SuggestionsAnswer,
} from '../../domain/public/invitees.ts'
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
  directory: Pick<Directory, 'members' | 'search'>
  invitableGroups: Pick<InvitableGroupStore, 'emails'>
}) {
  return createAction(routes.meetings.directory, {
    middleware: [requireOrganiser()],
    async handler(context) {
      let params = context.url.searchParams
      let allowed = await invitableGroups.emails()
      let organiser = context.auth.identity.email

      let group = params.get('group')
      if (group !== null) {
        let email = normalizeAddress(group)
        if (!allowed.has(email)) return json({ status: 'unknown-group' })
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
      let answer = await directory.search(query)
      if (answer.status !== 'ok') return json({ status: 'unavailable' })
      return json({
        groups: answer.groups.filter((found) => allowed.has(normalizeAddress(found.email))),
        people: answer.people
          .filter((person) => normalizeAddress(person.email) !== organiser)
          .slice(0, MAX_SUGGESTED_PEOPLE),
        status: 'ok',
      })
    },
  })
}
