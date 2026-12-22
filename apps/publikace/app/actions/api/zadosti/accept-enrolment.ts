import { createAction } from 'remix/router'

import type { AcceptOutcome, EnrolmentStore } from '../../../data/enrolments.server.ts'
import { routes } from '../../../routes.ts'
import { parseAcceptQuestion } from './enrolment-question.ts'
import { answerZadosti, type ZadostiCall } from './signed-question.ts'

/** What Žádosti is told of the acceptance it sent, a repeated one by what the first one wrote. */
export type AcceptAnswer = AcceptOutcome

/**
 * `POST /api/v1/zadosti/enrolment/accept`: writes an enrolment an editor-in-chief accepted in
 * Žádosti to the roster, once however many times it is sent.
 */
export function acceptEnrolment({
  call,
  enrolments,
}: {
  call: ZadostiCall
  enrolments: Pick<EnrolmentStore, 'accept'>
}) {
  return createAction(routes.api.zadosti.accept, ({ request }) =>
    answerZadosti(request, call, {
      async answer({ acceptedBy, ...enrolment }, at) {
        let body: AcceptAnswer = await enrolments.accept({ ...enrolment, at, by: acceptedBy })
        let outcome =
          body.kind === 'changed'
            ? 'the roster changed'
            : `${body.acceptance.outcome}${body.isRepeated ? ', repeated' : ''}`
        return { body, outcome: `accept: ${outcome}` }
      },
      parse: parseAcceptQuestion,
    }),
  )
}
