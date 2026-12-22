import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { flashToast, type PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { DonationStore } from '../../../data/donations.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { parseDeclineForm } from '../../../domain/decision-form.ts'
import { donationsMailbox } from '../../../domain/mailboxes.ts'
import { hasErrors } from '../../../domain/request-form.ts'
import { DONATION_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { donationEndedEmail } from '../../../mail/donation-ended-email.server.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { createDecisionQueue } from '../requests/decision-queue.ts'
import { listHref } from '../requests/list-href.ts'
import type { AllowedRequest, PageContext, RequestAccess } from '../requests/request-access.tsx'
import type { DonationPages } from './pages.tsx'

export type DonationsControllerDependencies = {
  access: RequestAccess
  /** The association's domain, without the `@`. */
  domain: string
  donations: Pick<DonationStore, 'deleteWaiting' | 'find'>
  /** The mail service of `zadosti@`, for the e-mail about an ended request. */
  mailer: Mailer
  pages: DonationPages
  requests: Pick<RequestStore, 'recordMailFailed'>
}

const SENT_TOAST: PageToast = { message: tied`Žádost je smazaná.`, tone: 'neutral' }
const ENDED_TOAST: PageToast = {
  message: tied`E-mail byl odeslán a žádost je smazaná.`,
  tone: 'neutral',
}
/* Somebody else decided the request first, and so deleted it: nothing is written. */
const ALREADY_DECIDED_TOAST: PageToast = {
  message: tied`Žádost už je vyřízená.`,
  tone: 'neutral',
}

function backToQueue(context: PageContext, toast: PageToast): Response {
  flashToast(context, toast)
  return redirect(listHref({ kind: DONATION_KIND.id, state: 'waiting' }), 303)
}

/**
 * The two ways a donation request ends (`21c`, `21d`), each a dialog over the request at its own
 * address. Both delete the request with everything about it, so the report on the queue is the
 * only trace, and whoever comes second is told that the request was decided.
 */
export default function createDonationsController({
  access,
  domain,
  donations,
  mailer,
  pages,
  requests,
}: DonationsControllerDependencies) {
  let oneDecisionAtATime = createDecisionQueue()

  /** The donation request at the address; `notFound` for a request of another kind. */
  async function allowedDonation(
    context: PageContext,
    param: string | undefined,
  ): Promise<AllowedRequest | Response> {
    let found = await access.allowedRequest(context, param)
    if (found instanceof Response || found.kind.id === DONATION_KIND.id) return found
    return access.notFound(context)
  }

  /**
   * The donation request a decision is posted for. For whoever decides donations, one that is
   * there no more was decided meanwhile.
   */
  async function decidedDonation(
    context: PageContext & { params: { id?: string } },
  ): Promise<AllowedRequest | Response> {
    let found = await allowedDonation(context, context.params.id)
    let isDecider = context.auth.identity.access.kinds.get(DONATION_KIND.id) === 'decides'
    return found instanceof Response && found.status === 404 && isDecider
      ? backToQueue(context, ALREADY_DECIDED_TOAST)
      : found
  }

  return createController(routes.admin.donations, {
    actions: {
      askSent: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await allowedDonation(context, context.params.id)
          if (found instanceof Response) return found
          return pages.request(context, found.id, { dialog: { kind: 'sent' }, status: 200 })
        },
      },

      markSent: {
        middleware: [requireDecider()],
        handler(context) {
          return oneDecisionAtATime(context.params.id, async () => {
            let found = await decidedDonation(context)
            if (found instanceof Response) return found
            let isDeleted = await donations.deleteWaiting(found.id)
            return backToQueue(context, isDeleted ? SENT_TOAST : ALREADY_DECIDED_TOAST)
          })
        },
      },

      askEnd: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await allowedDonation(context, context.params.id)
          if (found instanceof Response) return found
          let form = { errors: {}, values: { reason: '' } }
          return pages.request(context, found.id, {
            dialog: { form, isUnsent: false, kind: 'end' },
            status: 200,
          })
        },
      },

      /*
       * The one e-mail that goes before the write: the request holds the address, and nothing is
       * left to send again from once it is deleted. Its key is the request's, so an attempt
       * repeated after a lost answer sends no second e-mail.
       */
      end: {
        middleware: [requireDecider()],
        handler(context) {
          return oneDecisionAtATime(context.params.id, async () => {
            let found = await decidedDonation(context)
            if (found instanceof Response) return found
            let { id, request } = found
            let form = parseDeclineForm(context.get(FormData) as FormData)
            if (hasErrors(form.errors)) {
              return pages.request(context, id, {
                dialog: { form, isUnsent: false, kind: 'end' },
                status: 422,
              })
            }
            let donation = await donations.find(id)
            if (donation === null) return backToQueue(context, ALREADY_DECIDED_TOAST)

            let result = await mailer(
              donationEndedEmail({
                reason: form.values.reason,
                replyTo: donationsMailbox(domain),
                requestId: id,
                to: request.contactEmail,
                year: donation.year,
              }),
            )
            if (!result.ok) {
              await requests.recordMailFailed(id, 'ended', now())
              return pages.request(context, id, {
                dialog: { form, isUnsent: true, kind: 'end' },
                status: 200,
              })
            }
            await donations.deleteWaiting(id)
            return backToQueue(context, ENDED_TOAST)
          })
        },
      },
    },
  })
}
