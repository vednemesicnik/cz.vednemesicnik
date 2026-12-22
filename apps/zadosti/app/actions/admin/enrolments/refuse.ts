import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'
import { ENVELOPE_WINDOW } from '@vednemesicnik/server-kit/signed-envelope.server.ts'

import { type DeclineForm, parseDeclineForm } from '../../../domain/decision-form.ts'
import { hasErrors } from '../../../domain/request-form.ts'
import { now } from '../../../domain/time.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import type { Roster } from '../../../roster/roster.server.ts'
import { routes } from '../../../routes.ts'
import type { DecideRequest } from '../requests/decide-request.ts'
import type { DecisionQueue } from '../requests/decision-queue.ts'
import { finishInsteadOfRefusingHref } from './accept.ts'
import type { EnrolmentPages } from './pages.tsx'
import type { FindWaitingEnrolment, WaitingEnrolment } from './waiting-enrolment.ts'

export type RefuseDependencies = {
  decide: DecideRequest
  findWaiting: FindWaitingEnrolment
  oneDecisionAtATime: DecisionQueue
  pages: EnrolmentPages
  roster: Roster
}

/*
 * How long an acceptance nobody confirmed may still land after it was sent: Publikace takes a
 * signed call this long, and the minute is for the two clocks.
 */
const ATTEMPT_LIFETIME = ENVELOPE_WINDOW.add({ minutes: 1 })

/**
 * Whether the enrolment may be refused (`22m`). One whose acceptance nobody confirmed may already
 * have its person on the roster, so Publikace is asked first; `unsettled` while it does not say,
 * or while that acceptance may still be on its way.
 */
async function standingOf(
  { enrolment: { attemptedAt }, question }: WaitingEnrolment,
  roster: Roster,
): Promise<'accepted' | 'refusable' | 'unsettled'> {
  if (attemptedAt === null) return 'refusable'
  let outcome = await roster.lookUp(question)
  if (outcome.kind === 'unanswered') return 'unsettled'
  let { earlier } = outcome.lookup
  if (earlier !== null) return earlier.kind === 'accepted' ? 'accepted' : 'refusable'
  let isPast = Temporal.Instant.compare(attemptedAt.add(ATTEMPT_LIFETIME), now()) <= 0
  return isPast ? 'refusable' : 'unsettled'
}

/** _Nepřijmout do redakce_ (`22f`), or what stands in its way (`22m`). */
export function askRefuse({ findWaiting, pages, roster }: RefuseDependencies) {
  return createAction(routes.admin.enrolments.askRefuse, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await findWaiting(context, { isDecision: false })
      if (found instanceof Response) return found
      let standing = await standingOf(found, roster)
      if (standing === 'accepted') return redirect(finishInsteadOfRefusingHref(found.id), 303)
      if (standing === 'unsettled') {
        return pages.request(context, found.id, {
          dialog: { block: { kind: 'refuse' }, kind: 'blocked' },
          status: 200,
        })
      }
      let form: DeclineForm = { errors: {}, values: { reason: '' } }
      return pages.request(context, found.id, {
        dialog: { form, isUnsettled: false, kind: 'refuse' },
        status: 200,
      })
    },
  })
}

/** Refuses the enrolment, never one whose person is on the roster by it. */
export function refuse(dependencies: RefuseDependencies) {
  let { decide, findWaiting, oneDecisionAtATime, pages, roster } = dependencies

  return createAction(routes.admin.enrolments.refuse, {
    middleware: [requireDecider()],
    handler: (context) =>
      oneDecisionAtATime(context.params.id, async () => {
        let found = await findWaiting(context, { isDecision: true })
        if (found instanceof Response) return found
        let form = parseDeclineForm(context.get(FormData) as FormData)
        if (hasErrors(form.errors)) {
          return pages.request(context, found.id, {
            dialog: { form, isUnsettled: false, kind: 'refuse' },
            status: 422,
          })
        }
        let standing = await standingOf(found, roster)
        if (standing === 'accepted') return redirect(finishInsteadOfRefusingHref(found.id), 303)
        if (standing === 'unsettled') {
          return pages.request(context, found.id, {
            dialog: { form, isUnsettled: true, kind: 'refuse' },
            status: 200,
          })
        }
        return decide(context, found.request, { kind: 'declined', reason: form.values.reason })
      }),
  })
}
