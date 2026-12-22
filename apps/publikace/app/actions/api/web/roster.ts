import { readCappedText } from '@vednemesicnik/server-kit/capped-body.server.ts'
import {
  type EnvelopeCaller,
  verifyEnvelope,
} from '@vednemesicnik/server-kit/signed-envelope.server.ts'
import { createAction } from 'remix/router'

import type { RosterStore } from '../../../data/roster.server.ts'
import { routes } from '../../../routes.ts'
import { countRecent } from './count-recent.ts'

/** The largest body read; the signed question itself carries nothing. */
export const ROSTER_BODY_LIMIT = 4096

/** How many answers one caller gets in an hour. The web asks every 30 minutes. */
export const ROSTER_ANSWERS_PER_HOUR = 60

export type WebRosterDependencies = {
  /** The web, or nobody while `SOURCE_SECRET_WEB` is unset. */
  callers: readonly EnvelopeCaller[]
  now: () => Temporal.Instant
  roster: Pick<RosterStore, 'readWhole'>
}

/**
 * What the web is told of the roster: the roles in the order it shows them, everybody with their
 * roles and whether they are in the newsroom, and the IDs of those erased on their request.
 */
export type RosterAnswer = {
  people: { id: string; isInNewsroom: boolean; name: string; roleIds: string[] }[]
  removedIds: string[]
  roles: { id: string; name: string; webLabel: string }[]
}

const HEADERS = { 'Cache-Control': 'no-store' }

function refuse(status: number, error: string): Response {
  console.log(`[web] refused: ${error}`)
  return Response.json({ error }, { headers: HEADERS, status })
}

/**
 * `POST /api/v1/web/roster`, the web's question who is on the newsroom's roster, which it keeps as
 * its authors. Names what it answers field by field, so an address or a date of a person never
 * leaves with it (security § What the API answers). The limit is counted in the process, since a
 * restart loses nothing by starting it again.
 */
export function createAnswerRosterAction({ callers, now, roster }: WebRosterDependencies) {
  let hasRoom = countRecent(ROSTER_ANSWERS_PER_HOUR, Temporal.Duration.from({ hours: 1 }))

  return createAction(routes.api.web.roster, async (context) => {
    if (callers.length === 0) return new Response('Not Found', { status: 404 })
    let body = await readCappedText(context.request, ROSTER_BODY_LIMIT)
    if (body === null) return refuse(413, 'too_large')
    let at = now()
    let envelope = verifyEnvelope(body, callers, at)
    if (!envelope.ok) return refuse(401, 'invalid_signature')
    if (!hasRoom(envelope.caller, at)) return refuse(429, 'too_many_requests')

    let { people, removedIds, roles } = await roster.readWhole()
    let answer: RosterAnswer = {
      people: people.map((person) => ({
        id: person.id,
        isInNewsroom: person.isInNewsroom,
        name: person.name,
        roleIds: person.roles.map((role) => role.id),
      })),
      removedIds,
      roles: roles.map(({ id, name, webLabel }) => ({ id, name, webLabel })),
    }
    console.log(`[web] roster: ${people.length} people, ${removedIds.length} removed`)
    return Response.json(answer, { headers: HEADERS })
  })
}
