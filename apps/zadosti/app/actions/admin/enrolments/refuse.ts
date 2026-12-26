import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import { type DeclineForm, parseDeclineForm } from '../../../domain/decision-form.ts'
import { hasErrors } from '../../../domain/request-form.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import type { Roster } from '../../../roster/roster.server.ts'
import { routes } from '../../../routes.ts'
import type { DecideRequest } from '../requests/decide-request.ts'
import type { DecisionQueue } from '../requests/decision-queue.ts'
import { finishInsteadOfRefusingHref } from './accept.ts'
import { queueViewOf } from '../requests/queue-view.ts'
import type { EnrolmentPages } from './pages.tsx'
import type { RefusalObstacle } from './roster-words.ts'
import { settleAttempt } from './settle-attempt.ts'
import type { FindWaitingEnrolment, WaitingEnrolment } from './waiting-enrolment.ts'

export type RefuseDependencies = {
  decide: DecideRequest
  enrolments: Pick<EnrolmentStore, 'clearAttempt'>
  findWaiting: FindWaitingEnrolment
  oneDecisionAtATime: DecisionQueue
  pages: EnrolmentPages
  roster: Roster
}

/**
 * Whether the enrolment may be refused (`22m`). One whose acceptance nobody confirmed may already
 * have its person on the roster, so Publikace is asked first; `unsettled` while it does not say,
 * or while that acceptance may still land.
 */
type Standing =
  | { kind: 'accepted' }
  | { kind: 'refusable' }
  | { kind: 'unsettled'; obstacle: RefusalObstacle }

async function standingOf(
  { enrolments, roster }: Pick<RefuseDependencies, 'enrolments' | 'roster'>,
  found: WaitingEnrolment,
): Promise<Standing> {
  if (found.enrolment.attemptedAt === null) return { kind: 'refusable' }
  let outcome = await roster.lookUp(found.question)
  if (outcome.kind === 'unanswered') return { kind: 'unsettled', obstacle: 'unanswered' }
  let { earlier } = outcome.lookup
  if (earlier !== null) return { kind: earlier.kind === 'accepted' ? 'accepted' : 'refusable' }
  let landsUntil = await settleAttempt(enrolments, found)
  return landsUntil === null
    ? { kind: 'refusable' }
    : { kind: 'unsettled', obstacle: { landsUntil } }
}

/** _Nepřijmout do redakce_ (`22f`), or what stands in its way (`22m`). */
export function askRefuse(dependencies: RefuseDependencies) {
  let { findWaiting, pages } = dependencies

  return createAction(routes.admin.enrolments.askRefuse, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await findWaiting(context, { isDecision: false })
      if (found instanceof Response) return found
      let standing = await standingOf(dependencies, found)
      if (standing.kind === 'accepted')
        return redirect(
          finishInsteadOfRefusingHref({ id: found.id, view: queueViewOf(context) }),
          303,
        )
      if (standing.kind === 'unsettled') {
        return pages.request(context, found.id, {
          dialog: { block: { kind: 'refuse', obstacle: standing.obstacle }, kind: 'blocked' },
          status: 200,
        })
      }
      let form: DeclineForm = { errors: {}, values: { reason: '' } }
      return pages.request(context, found.id, {
        dialog: { form, kind: 'refuse', obstacle: null },
        status: 200,
      })
    },
  })
}

/** Refuses the enrolment, never one whose person is on the roster by it. */
export function refuse(dependencies: RefuseDependencies) {
  let { decide, findWaiting, oneDecisionAtATime, pages } = dependencies

  return createAction(routes.admin.enrolments.refuse, {
    middleware: [requireDecider()],
    handler: (context) =>
      oneDecisionAtATime(context.params.id, async () => {
        let found = await findWaiting(context, { isDecision: true })
        if (found instanceof Response) return found
        let form = parseDeclineForm(context.get(FormData) as FormData)
        if (hasErrors(form.errors)) {
          return pages.request(context, found.id, {
            dialog: { form, kind: 'refuse', obstacle: null },
            status: 422,
          })
        }
        let standing = await standingOf(dependencies, found)
        if (standing.kind === 'accepted') {
          return redirect(
            finishInsteadOfRefusingHref({ id: found.id, view: queueViewOf(context) }),
            303,
          )
        }
        if (standing.kind === 'unsettled') {
          return pages.request(context, found.id, {
            dialog: { form, kind: 'refuse', obstacle: standing.obstacle },
            status: 200,
          })
        }
        return decide(context, found.request, { kind: 'declined', reason: form.values.reason })
      }),
  })
}
