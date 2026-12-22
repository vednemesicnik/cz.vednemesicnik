import { createAction } from 'remix/router'

import type { Acceptance, EnrolmentStore } from '../../../data/enrolments.server.ts'
import type { EnrolmentMatch } from '../../../domain/enrolment.ts'
import { routes } from '../../../routes.ts'
import { parseLookupQuestion } from './enrolment-question.ts'
import { answerZadosti, type ZadostiCall } from './signed-question.ts'

/** What Žádosti is told before an editor-in-chief decides about an enrolment. */
export type LookupAnswer = {
  /** What the enrolment wrote to the roster, `null` while it wrote nothing. */
  accepted: Acceptance | null
  /** Only those who have the applicant's name or address, the strongest match first. */
  people: {
    emails: string[]
    id: string
    isInNewsroom: boolean
    /** A day, `2026-12-21`; `null` where nobody knows it. */
    joinedOn: string | null
    leftOn: string | null
    match: EnrolmentMatch
    name: string
    roles: string[]
  }[]
  roles: { id: string; name: string }[]
}

/**
 * `POST /api/v1/zadosti/enrolment/lookup`: which roles there are, whom on the roster the applicant
 * may already be, and whether the enrolment was written already. Žádosti gets the addresses and the
 * days of those who match and nothing of anybody else (docs/security.md § The API).
 */
export function lookUpEnrolment({
  call,
  enrolments,
}: {
  call: ZadostiCall
  enrolments: Pick<EnrolmentStore, 'lookUp'>
}) {
  return createAction(routes.api.zadosti.lookUp, ({ request }) =>
    answerZadosti(request, call, {
      async answer(enrolment) {
        let { acceptance, candidates, roles } = await enrolments.lookUp(enrolment)
        let body: LookupAnswer = {
          accepted: acceptance,
          people: candidates.map(({ match, person }) => ({
            emails: person.emails,
            id: person.id,
            isInNewsroom: person.isInNewsroom,
            joinedOn: person.joinedOn?.toString() ?? null,
            leftOn: person.leftOn?.toString() ?? null,
            match,
            name: person.name,
            roles: person.roles.map(({ name }) => name),
          })),
          roles: roles.map(({ id, name }) => ({ id, name })),
        }
        let state = acceptance === null ? 'not accepted' : 'accepted before'
        return { body, outcome: `lookup: ${candidates.length} match, ${state}` }
      },
      parse: parseLookupQuestion,
    }),
  )
}
