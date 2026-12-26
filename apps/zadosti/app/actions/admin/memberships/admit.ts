import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { Admission } from '../../../data/admissions.server.ts'
import type { RequestStore, VerifiedRequest } from '../../../data/requests.server.ts'
import {
  DECIDED_ON_FIELD,
  EMPTY_ADMISSION_FORM,
  readAdmissionForm,
} from '../../../domain/admission-form.ts'
import { MEMBERSHIP_KIND } from '../../../domain/request-kinds.ts'
import type {
  AdmissionOutcome,
  AdmissionRecorder,
} from '../../../membership/record-admission.server.ts'
import type { MembershipAdmissions } from '../../../membership/membership-admissions.server.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToQueue, nextWaitingId } from '../requests/back-to-queue.ts'
import { backToRequest } from '../requests/back-to-request.ts'
import type { DecisionQueue } from '../requests/decision-queue.ts'
import type { PageContext, RequestAccess } from '../requests/request-access.tsx'
import { ADMISSION_TOASTS, earlierDayToast } from './admission-words.ts'
import {
  allowedApplication,
  ALREADY_ENDED_TOAST,
  decidedApplication,
} from './allowed-application.ts'
import { decisionDays } from './decision-days.ts'
import type { MembershipPages } from './pages.tsx'

export type AdmitDependencies = {
  access: RequestAccess
  admissions: Pick<MembershipAdmissions, 'isReady' | 'recorder' | 'store'>
  oneDecisionAtATime: DecisionQueue
  pages: MembershipPages
  requests: Pick<RequestStore, 'listByState'>
}

/** The dialog _Zapsat přijetí_ (`23e`), while the admission can be recorded. */
export function createAskAdmitAction({ access, admissions, pages }: AdmitDependencies) {
  return createAction(routes.admin.memberships.askAdmit, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await allowedApplication(access, context, context.params.id)
      if (found instanceof Response) return found
      let isBegun = (await admissions.store.find(found.id)) !== null
      if (isBegun || !(await admissions.isReady())) return backToRequest(context, found.id)
      return pages.request(context, found.id, {
        dialog: { form: EMPTY_ADMISSION_FORM, isRefused: false, kind: 'admit' },
        status: 200,
      })
    },
  })
}

/**
 * Records the admission with the day from the dialog, or finishes one that was begun. The dialog's
 * form carries the day and _Dokončit přijetí_ carries none, which tells the two apart: a day sent
 * over an admission somebody else began meanwhile records nothing.
 */
export function createAdmitAction(dependencies: AdmitDependencies) {
  let { access, admissions, oneDecisionAtATime, pages, requests } = dependencies

  /** The page an outcome leaves the person on; a dialog that stays is `record`'s own. */
  async function leave(
    context: PageContext,
    request: VerifiedRequest,
    outcome: AdmissionOutcome,
  ): Promise<Response> {
    if (outcome === 'ended' || outcome === 'recorded') {
      return backToQueue(context, {
        kind: MEMBERSHIP_KIND,
        nextId: await nextWaitingId(requests, request),
        toast: outcome === 'ended' ? ALREADY_ENDED_TOAST : ADMISSION_TOASTS.recorded,
      })
    }
    /* The page says what to do about the account by itself (`23f`). */
    if (outcome !== 'no-account') flashToast(context, ADMISSION_TOASTS[outcome])
    return backToRequest(context, request.id)
  }

  async function finish(
    context: PageContext,
    recorder: AdmissionRecorder,
    request: VerifiedRequest,
    admission: Admission | null,
  ): Promise<Response> {
    let { id } = request
    /* Another window found out meanwhile that nothing had been written. */
    if (admission === null) return leave(context, request, 'not-written')
    /* Only the e-mail is left, which has a button of its own. */
    if (admission.rowWrittenAt !== null) return backToRequest(context, id)
    return leave(
      context,
      request,
      await recorder.finish(request, admission, context.auth.identity.id),
    )
  }

  async function record(
    context: PageContext,
    recorder: AdmissionRecorder,
    request: VerifiedRequest,
    admission: Admission | null,
  ): Promise<Response> {
    let { id } = request
    if (admission !== null) {
      flashToast(context, earlierDayToast(admission.decidedOn))
      return backToRequest(context, id)
    }
    let reading = readAdmissionForm(
      context.get(FormData) as FormData,
      decisionDays(request.verifiedAt),
    )
    if (!reading.ok) {
      return pages.request(context, id, {
        dialog: { form: reading.form, isRefused: false, kind: 'admit' },
        status: 422,
      })
    }
    let outcome = await recorder.record(request, reading.decidedOn, context.auth.identity.id)
    if (outcome === 'not-written') {
      return pages.request(context, id, {
        dialog: { form: reading.form, isRefused: true, kind: 'admit' },
        status: 200,
      })
    }
    return leave(context, request, outcome)
  }

  return createAction(routes.admin.memberships.admit, {
    middleware: [requireDecider()],
    handler: (context) =>
      oneDecisionAtATime(context.params.id, async () => {
        let found = await decidedApplication(access, context)
        if (found instanceof Response) return found
        let { recorder } = admissions
        if (recorder === null || !(await admissions.isReady()))
          return backToRequest(context, found.id)
        let admission = await admissions.store.find(found.id)
        let isDated = (context.get(FormData) as FormData).has(DECIDED_ON_FIELD)
        return (isDated ? record : finish)(context, recorder, found.request, admission)
      }),
  })
}
