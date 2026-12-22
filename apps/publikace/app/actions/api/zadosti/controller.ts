import { createController } from 'remix/router'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import { routes } from '../../../routes.ts'
import { countRecent } from '../count-recent.ts'
import { acceptEnrolment } from './accept-enrolment.ts'
import { lookUpEnrolment } from './look-up-enrolment.ts'
import type { ZadostiCall } from './signed-question.ts'

/** How many questions Žádosti gets answered in an hour, both kinds together. */
export const ENROLMENT_ANSWERS_PER_HOUR = 240

/**
 * Žádosti's questions about an enrolment to the newsroom. The limit is counted in the process, since
 * a restart loses nothing by starting it again.
 */
export default function createZadostiController({
  callers,
  enrolments,
  now,
}: Pick<ZadostiCall, 'callers' | 'now'> & { enrolments: EnrolmentStore }) {
  let hasRoom = countRecent(ENROLMENT_ANSWERS_PER_HOUR, Temporal.Duration.from({ hours: 1 }))
  let call = { callers, hasRoom, now }
  return createController(routes.api.zadosti, {
    actions: {
      accept: acceptEnrolment({ call, enrolments }),
      lookUp: lookUpEnrolment({ call, enrolments }),
    },
  })
}
