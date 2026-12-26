import { createAction } from 'remix/router'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { proposeAddress } from '../../../domain/address.ts'
import { parseEnrolmentName } from '../../../domain/enrolment-form.ts'
import { hasErrors, type NameForm, parseNameForm } from '../../../domain/request-form.ts'
import { ENROLMENT_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { requireDecider } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import type { EnrolmentPages } from '../enrolments/pages.tsx'
import { backToRequest } from './back-to-request.ts'
import type { DecisionQueue } from './decision-queue.ts'
import { alreadyDecidedToast } from './decision-words.ts'
import type { AllowedRequest, PageContext, RequestAccess } from './request-access.tsx'
import type { RequestDialog } from './request-page.tsx'

export type CorrectNameDependencies = {
  /** The request at the address, unless its kind has no name to correct. */
  correctable(context: PageContext, param: string | undefined): Promise<AllowedRequest | Response>
  domain: string
  enrolmentPages: EnrolmentPages
  enrolments: Pick<EnrolmentStore, 'find'>
  notFound: RequestAccess['notFound']
  /**
   * An enrolment's name waits for its decision: accepted under one name, it must not turn to
   * another while the roster answers.
   */
  oneDecisionAtATime: DecisionQueue
  requestPage(context: PageContext, found: AllowedRequest, dialog: RequestDialog): Promise<Response>
  requests: Pick<RequestStore, 'correctName'>
}

/** The dialog over the page of the request's kind. */
async function nameDialog(
  { enrolmentPages, enrolments, requestPage }: CorrectNameDependencies,
  context: PageContext,
  found: AllowedRequest,
  form: NameForm,
): Promise<Response> {
  let { id, kind } = found
  if (kind.id !== ENROLMENT_KIND.id) return requestPage(context, found, { form, kind: 'name' })
  /* The roster may already have the person under this name (`22k`). */
  if ((await enrolments.find(id))?.attemptedAt != null) return backToRequest(context, id)
  return enrolmentPages.request(context, id, {
    dialog: { form, kind: 'name' },
    status: hasErrors(form.errors) ? 422 : 200,
  })
}

/** `20k`, `22c` at its own address; a request that no longer waits has no name to correct. */
export function askCorrectName(dependencies: CorrectNameDependencies) {
  return createAction(routes.admin.requests.askCorrectName, {
    middleware: [requireDecider()],
    async handler(context) {
      let found = await dependencies.correctable(context, context.params.id)
      if (found instanceof Response) return found
      if (found.request.state !== 'waiting') return backToRequest(context, found.id)
      let { firstName, lastName } = found.request
      return nameDialog(dependencies, context, found, {
        errors: {},
        values: { firstName, lastName },
      })
    },
  })
}

/** A name saved as it stood writes nothing and leaves no toast, like _Zrušit_ (`20k`). */
export function correctName(dependencies: CorrectNameDependencies) {
  let { correctable, domain, notFound, oneDecisionAtATime, requests } = dependencies

  async function handle(context: PageContext & { params: { id?: string } }): Promise<Response> {
    let found = await correctable(context, context.params.id)
    if (found instanceof Response) return found
    let { id, kind } = found
    let isEnrolment = kind.id === ENROLMENT_KIND.id
    let sent = context.get(FormData) as FormData
    let form = isEnrolment ? parseEnrolmentName(sent) : parseNameForm(sent)
    /* A request that stopped waiting meanwhile gets no dialog back, as on `GET` (`20k`). */
    if (hasErrors(form.errors) && found.request.state === 'waiting') {
      return nameDialog(dependencies, context, found, form)
    }

    let { firstName, lastName } = form.values
    let correction = hasErrors(form.errors)
      ? ({ outcome: 'decided' } as const)
      : await requests.correctName(
          id,
          {
            firstName,
            lastName,
            proposedAddress: isEnrolment ? null : proposeAddress(firstName, lastName, domain),
          },
          context.auth.identity.id,
          now(),
        )
    if (correction.outcome === 'gone') return notFound(context)
    if (correction.outcome === 'corrected') {
      flashToast(context, { message: 'Jméno je opravené.', tone: 'neutral' })
    }
    if (correction.outcome === 'decided') {
      flashToast(context, { message: alreadyDecidedToast(kind.id), tone: 'neutral' })
    }
    if (correction.outcome === 'unconfirmed') {
      flashToast(context, {
        message: tied`Jméno se nezměnilo. Přijetí zatím není potvrzené.`,
        tone: 'error',
      })
    }
    return backToRequest(context, id)
  }

  return createAction(routes.admin.requests.correctName, {
    middleware: [requireDecider()],
    handler: (context) => oneDecisionAtATime(context.params.id, () => handle(context)),
  })
}
