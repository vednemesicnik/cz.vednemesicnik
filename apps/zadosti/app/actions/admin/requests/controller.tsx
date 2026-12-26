import { createController } from 'remix/router'
import { flashToast, takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import {
  ACCOUNT_KIND,
  DONATION_KIND,
  ENROLMENT_KIND,
  kindById,
  MEMBERSHIP_KIND,
  type RequestKind,
} from '../../../domain/request-kinds.ts'
import { parseDeclineForm } from '../../../domain/decision-form.ts'
import { hasErrors } from '../../../domain/request-form.ts'
import { listedStateOf } from '../../../domain/request-state.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import type { DonationPages } from '../donations/pages.tsx'
import type { EnrolmentPages } from '../enrolments/pages.tsx'
import { goneMeanwhile } from '../memberships/allowed-application.ts'
import type { MembershipPages } from '../memberships/pages.tsx'
import type { ResendAdmissionMail } from '../memberships/resend-admission-mail.ts'
import { UnsurePage } from '../unsure-page.tsx'
import { backToRequest } from './back-to-request.ts'
import { askCorrectName, correctName } from './correct-name.ts'
import type { DecideRequest } from './decide-request.ts'
import type { DecisionQueue } from './decision-queue.ts'
import type { SendDecision } from './decision-sender.ts'
import { alreadyDecidedToast, decisionWords, RESEND_FAILED_TOAST } from './decision-words.ts'
import { ListPage } from './list-page.tsx'
import { queuePage } from './queue-page.ts'
import { queueViewOf } from './queue-view.ts'
import type { AllowedRequest, PageContext, RequestAccess } from './request-access.tsx'
import { type RequestDialog, RequestPage } from './request-page.tsx'

export type RequestsControllerDependencies = {
  access: RequestAccess
  /** The administrator and the notice address, from the deployment. */
  adminEmail: string
  decide: DecideRequest
  /** Without the `@`. */
  domain: string
  /** The donations' queue and request, which the list and the detail draw for their kind. */
  donationPages: DonationPages
  /** The enrolments', the same way. */
  enrolmentPages: EnrolmentPages
  enrolments: Pick<EnrolmentStore, 'find'>
  kinds: readonly RequestKind[]
  /** The applications for membership, the same way. */
  membershipPages: MembershipPages
  /** The enrolments' decisions, which a correction of a name waits for as they do for each other. */
  oneDecisionAtATime: DecisionQueue
  /** Žádosti's own address, which a queue's link to its form is built from. */
  origin: string
  requests: RequestStore
  /** _Poslat znovu_ of an application for membership, which it ends. */
  resendAdmissionMail: ResendAdmissionMail
  sendDecision: SendDecision
}

/**
 * The queues: one kind's list (`20b`, `20x`), one request (`20c`), the correction of its name
 * (`20k`), its decision (`20d`, `20e`) and _Poslat znovu_ (`20p`). Each reads the person's access
 * first (`app/auth/access.server.ts`): a kind they do not decide answers 404 on every page and
 * action, one whose group could not be asked shows only the strip of `20y`, and neither writes
 * anything. The other kinds have pages and decisions of their own (`../donations/`,
 * `../enrolments/`, `../memberships/`): their list and detail are drawn here, at the addresses every
 * kind shares, and _Založeno_ and _Zamítnuto_ answer 404 for them. An enrolment's name is corrected
 * here too, and _Poslat znovu_ is shared by every kind but the donations.
 */
export default function createRequestsController({
  access,
  adminEmail,
  decide,
  domain,
  donationPages,
  enrolmentPages,
  enrolments,
  kinds,
  membershipPages,
  oneDecisionAtATime,
  origin,
  requests,
  resendAdmissionMail,
  sendDecision,
}: RequestsControllerDependencies) {
  let { allowedRequest, frameOf, notFound } = access

  /**
   * The request at the address of an action donations and applications for membership do not have
   * here.
   *
   * @param options.hasEnrolments Whether enrolments have it.
   */
  async function decidableRequest(
    context: PageContext,
    param: string | undefined,
    { hasEnrolments }: { hasEnrolments: boolean },
  ): Promise<AllowedRequest | Response> {
    let found = await allowedRequest(context, param)
    return found instanceof Response ? found : withDecision(context, found, { hasEnrolments })
  }

  /** `notFound` for a request of a kind that is not decided here. */
  function withDecision(
    context: PageContext,
    found: AllowedRequest,
    { hasEnrolments }: { hasEnrolments: boolean },
  ): AllowedRequest | Response | Promise<Response> {
    let isMissing =
      found.kind.id === DONATION_KIND.id ||
      found.kind.id === MEMBERSHIP_KIND.id ||
      (found.kind.id === ENROLMENT_KIND.id && !hasEnrolments)
    return isMissing ? notFound(context) : found
  }

  /** One request's page, with a dialog over it when one stands at its address. */
  async function requestPage(
    context: PageContext,
    { id, kind }: AllowedRequest,
    dialog?: RequestDialog,
  ) {
    /* Read again: a correction or a decision may have just changed it. */
    let request = await requests.findVerified(id)
    if (request === null) return notFound(context)
    let [history, frame] = await Promise.all([requests.history(id), frameOf(context)])
    return context.render(
      <RequestPage
        dialog={dialog}
        frame={frame}
        history={history}
        kind={kind}
        request={request}
        toast={dialog === undefined ? takeToast(context) : undefined}
        view={queueViewOf(context)}
      />,
      {
        status:
          dialog !== undefined && 'form' in dialog && hasErrors(dialog.form.errors) ? 422 : 200,
      },
    )
  }

  /**
   * The request a dialog of `20d` or `20e` stands over, while it waits. Answers a response
   * instead: as `decidableRequest`, and the request's page once it was decided.
   */
  async function waitingRequest(
    context: PageContext,
    param: string | undefined,
  ): Promise<AllowedRequest | Response> {
    let found = await decidableRequest(context, param, { hasEnrolments: false })
    if (found instanceof Response) return found
    if (found.request.state !== 'waiting') return backToRequest(context, found.id)
    return found
  }

  /**
   * The request a decision is posted for. One decided meanwhile keeps its decision: back to its
   * page with a toast that says so, as `decide` does when the write loses the race.
   */
  async function waitingDecision(
    context: PageContext & { params: { id?: string } },
  ): Promise<AllowedRequest | Response> {
    let found = await waitingRequest(context, context.params.id)
    if (found instanceof Response && found.status === 303) {
      flashToast(context, { message: alreadyDecidedToast(ACCOUNT_KIND.id), tone: 'neutral' })
    }
    return found
  }

  let nameDependencies = {
    correctable: (context: PageContext, param: string | undefined) =>
      decidableRequest(context, param, { hasEnrolments: true }),
    domain,
    enrolmentPages,
    enrolments,
    notFound,
    oneDecisionAtATime,
    requestPage,
    requests,
  }

  return createController(routes.admin.requests, {
    actions: {
      /*
       * `?kind=` names the queue; without it, the first the person decides. A kind they do not
       * decide answers 404, and one whose group could not be asked only the strip (`20y`), as
       * does a person who decides no kind now while some could not be asked.
       */
      index: {
        middleware: [requireDecider()],
        async handler(context) {
          let standings = context.auth.identity.access.kinds
          let param = context.url.searchParams.get('kind')
          let kind =
            param === null
              ? (kinds.find((each) => standings.get(each.id) === 'decides') ?? null)
              : kindById(kinds, param)
          let standing = kind === null ? null : standings.get(kind.id)
          if (standing === 'unknown' || (param === null && kind === null)) {
            return context.render(
              <UnsurePage
                about="queues"
                active={kind === null ? 'none' : { queue: kind.id }}
                frame={await frameOf(context)}
                title={kind?.queueLabel ?? 'Žádosti'}
              />,
            )
          }
          if (kind === null || standing !== 'decides') {
            return new Response('Not Found', { status: 404 })
          }
          if (kind.id === DONATION_KIND.id) return donationPages.list(context)
          if (kind.id === ENROLMENT_KIND.id) return enrolmentPages.list(context)
          if (kind.id === MEMBERSHIP_KIND.id) return membershipPages.list(context)

          let state = listedStateOf(context.url.searchParams.get('state'))
          let [counts, listed, frame] = await Promise.all([
            requests.countByState(kind.id),
            requests.listByState(kind.id, state),
            frameOf(context),
          ])
          let queue = await queuePage(context, requests, {
            kind: kind.id,
            listed,
            sinceOf: ({ verifiedAt }) => verifiedAt,
            state,
          })
          return context.render(
            <ListPage
              counts={counts}
              frame={frame}
              kind={kind}
              noticeTo={kind.id === ACCOUNT_KIND.id ? adminEmail : null}
              origin={origin}
              queue={queue}
            />,
          )
        },
      },

      show: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await allowedRequest(context, context.params.id)
          if (found instanceof Response) return found
          if (found.kind.id === DONATION_KIND.id) return donationPages.request(context, found.id)
          if (found.kind.id === ENROLMENT_KIND.id) return enrolmentPages.request(context, found.id)
          if (found.kind.id === MEMBERSHIP_KIND.id)
            return membershipPages.request(context, found.id)
          return requestPage(context, found)
        },
      },

      askCorrectName: askCorrectName(nameDependencies),
      correctName: correctName(nameDependencies),

      /* `20d`, a confirmation with no field: the app does not ask for the created address. */
      askMarkDone: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await waitingRequest(context, context.params.id)
          if (found instanceof Response) return found
          return requestPage(context, found, { kind: 'done' })
        },
      },

      markDone: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await waitingDecision(context)
          if (found instanceof Response) return found
          return decide(context, found.request, { kind: 'done' })
        },
      },

      /* `20e`, with an empty reason. */
      askDecline: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await waitingRequest(context, context.params.id)
          if (found instanceof Response) return found
          return requestPage(context, found, {
            form: { errors: {}, values: { reason: '' } },
            kind: 'decline',
          })
        },
      },

      decline: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await waitingDecision(context)
          if (found instanceof Response) return found
          let form = parseDeclineForm(context.get(FormData) as FormData)
          if (hasErrors(form.errors)) {
            return requestPage(context, found, { form, kind: 'decline' })
          }
          return decide(context, found.request, { kind: 'declined', reason: form.values.reason })
        },
      },

      /*
       * `20p`: only a decided request whose e-mail did not go sends it. One another window sent
       * meanwhile reports it as sent, since the applicant has it; a waiting one does nothing.
       */
      resendMail: {
        middleware: [requireDecider()],
        async handler(context) {
          let asked = await allowedRequest(context, context.params.id)
          if (asked instanceof Response) return goneMeanwhile(context, asked)
          if (asked.kind.id === MEMBERSHIP_KIND.id) return resendAdmissionMail(context, asked.id)
          let found = await withDecision(context, asked, { hasEnrolments: true })
          if (found instanceof Response) return found
          let { id, request } = found
          let { decision } = request
          if (decision === null) return backToRequest(context, id)
          if (decision.mailedAt !== null) {
            flashToast(context, {
              message: decisionWords(found.kind.id, decision.kind).resentToast,
              tone: 'neutral',
            })
            return backToRequest(context, id)
          }
          let isSent = await sendDecision(request, decision)
          flashToast(
            context,
            isSent
              ? {
                  message: decisionWords(found.kind.id, decision.kind).resentToast,
                  tone: 'neutral',
                }
              : { message: RESEND_FAILED_TOAST, tone: 'error' },
          )
          return backToRequest(context, id)
        },
      },
    },
  })
}
