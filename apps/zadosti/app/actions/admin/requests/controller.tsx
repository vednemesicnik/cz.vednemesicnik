import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { flashToast, takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type {
  Decision,
  DecisionInput,
  RequestStore,
  VerifiedRequest,
} from '../../../data/requests.server.ts'
import { proposeAddress } from '../../../domain/address.ts'
import { ACCOUNT_KIND, kindById, type RequestKind } from '../../../domain/request-kinds.ts'
import { parseDeclineForm } from '../../../domain/decision-form.ts'
import { hasErrors, parseNameForm } from '../../../domain/request-form.ts'
import { listedStateOf } from '../../../domain/request-state.ts'
import { now } from '../../../domain/time.ts'
import { decisionEmail } from '../../../mail/decision-email.server.ts'
import { requireDecider, type SignedInPerson } from '../../../middleware/auth.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import { retryHref } from '../../../ui/retry-href.ts'
import { adminFrame } from '../admin-frame.ts'
import { UnsurePage } from '../unsure-page.tsx'
import { ListPage } from './list-page.tsx'
import { type RequestDialog, RequestPage } from './request-page.tsx'

export type RequestsControllerDependencies = {
  /** The administrator and the notice address, from the deployment. */
  adminEmail: string
  /** Without the `@`. */
  domain: string
  kinds: readonly RequestKind[]
  /** The mail service of `zadosti@`, for the e-mail about a decision. */
  mailer: Mailer
  requests: RequestStore
}

/* What a decision or _Poslat znovu_ reports, by the e-mail it is about (`20n`, `20o`, `20p`). */
const DECIDED_TOASTS: Record<Decision['kind'], { failed: string; sent: string }> = {
  declined: {
    failed: tied`Žádost je zamítnutá, ale e-mail se nepodařilo odeslat.`,
    sent: tied`Žádost je zamítnutá a e-mail byl odeslán.`,
  },
  done: {
    failed: tied`Žádost je označená jako založená, ale e-mail se nepodařilo odeslat.`,
    sent: tied`Žádost je označená jako založená a e-mail byl odeslán.`,
  },
}

const RESENT_TOASTS: Record<Decision['kind'], string> = {
  declined: tied`E-mail o zamítnutí žádosti byl odeslán.`,
  done: tied`E-mail o založení účtu byl odeslán.`,
}

const RESEND_FAILED_TOAST = tied`Zkuste e-mail poslat později. Ani tentokrát se ho nepodařilo odeslat.`

/* Another window decided the request first: nothing was written (`20d`, `20e`, `20k`). */
const ALREADY_DECIDED_TOAST = tied`Žádost už je vyřízená.`

const NOT_FOUND = () => new Response('Not Found', { status: 404 })

/** The id in the address, when it is one a request could have. */
function requestIdOf(value: string | undefined): string | null {
  return isRowId(value) ? value : null
}

/** What a page of a signed-in person draws with, whatever its route's params. */
type PageContext = Pick<AppContext, 'get' | 'render' | 'url'> & {
  auth: { identity: SignedInPerson }
}

/** A request the person decides, with its kind. */
type AllowedRequest = { id: string; kind: RequestKind; request: VerifiedRequest }

function backToRequest(id: string): Response {
  return redirect(routes.admin.requests.show.href({ id }), 303)
}

/**
 * The queues: one kind's list (`20b`, `20x`), one request (`20c`), the correction of its name
 * (`20k`), its decision (`20d`, `20e`) and _Poslat znovu_ (`20p`). Each reads the person's access
 * first (`app/auth/access.server.ts`): a kind they do not decide answers 404 on every page and
 * action, one whose group could not be asked shows only the strip of `20y`, and neither writes
 * anything.
 */
export default function createRequestsController({
  adminEmail,
  domain,
  kinds,
  mailer,
  requests,
}: RequestsControllerDependencies) {
  function frameOf(context: PageContext) {
    return adminFrame(context, { kinds, requests })
  }

  /**
   * The request at the address when the person decides its kind. Answers a response instead: 404
   * for no request and for a kind they do not decide, and the strip of `20y`, with nothing of the
   * request, for a kind whose group could not be asked.
   */
  async function allowedRequest(
    context: PageContext,
    param: string | undefined,
  ): Promise<AllowedRequest | Response> {
    let id = requestIdOf(param)
    let request = id === null ? null : await requests.findVerified(id)
    if (id === null || request === null) return NOT_FOUND()
    let kind = kindById(kinds, request.kind)
    let standing = kind === null ? 'not' : context.auth.identity.access.kinds.get(kind.id)
    if (kind !== null && standing === 'unknown') {
      /* An action answers with this page too, and only the request's page is there to open again. */
      let pageHref = routes.admin.requests.show.href({ id })
      return context.render(
        <UnsurePage
          about="request"
          active="none"
          frame={{
            ...(await frameOf(context)),
            retryHref: retryHref(new URL(pageHref, context.url)),
          }}
          pageHref={pageHref}
          title="Žádost"
        />,
      )
    }
    if (kind === null || standing !== 'decides') return NOT_FOUND()
    return { id, kind, request }
  }

  /** One request's page, with a dialog over it when one stands at its address. */
  async function requestPage(
    context: PageContext,
    { id, kind }: AllowedRequest,
    dialog?: RequestDialog,
  ) {
    /* Read again: a correction or a decision may have just changed it. */
    let request = await requests.findVerified(id)
    if (request === null) return NOT_FOUND()
    let [history, frame] = await Promise.all([requests.history(id), frameOf(context)])
    return context.render(
      <RequestPage
        dialog={dialog}
        frame={frame}
        history={history}
        kind={kind}
        request={request}
        toast={dialog === undefined ? takeToast(context) : undefined}
      />,
      {
        status:
          dialog !== undefined && 'form' in dialog && hasErrors(dialog.form.errors) ? 422 : 200,
      },
    )
  }

  /**
   * The request a dialog of `20d`, `20e` or `20k` stands over, while it waits. Answers a response
   * instead: as `allowedRequest`, and the request's page once it was decided.
   */
  async function waitingRequest(
    context: PageContext,
    param: string | undefined,
  ): Promise<AllowedRequest | Response> {
    let found = await allowedRequest(context, param)
    if (found instanceof Response) return found
    if (found.request.state !== 'waiting') return backToRequest(found.id)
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
      flashToast(context, { message: ALREADY_DECIDED_TOAST, tone: 'neutral' })
    }
    return found
  }

  /**
   * Sends the e-mail about the decision and records how it went: when the mail service took it,
   * or a `mail_failed` row. Answers whether it went.
   */
  async function sendDecision(
    request: Pick<VerifiedRequest, 'contactEmail' | 'id' | 'rowid'>,
    decision: Decision,
  ): Promise<boolean> {
    let result = await mailer(
      decisionEmail({
        replyTo: adminEmail,
        request: { contactEmail: request.contactEmail, decision, rowid: request.rowid },
      }),
    )
    if (result.ok) await requests.markDecisionMailed(request.id, now())
    else await requests.recordMailFailed(request.id, decision.kind, now())
    return result.ok
  }

  /**
   * Writes the decision and only then sends the e-mail, so a failed e-mail never undoes it. A
   * request another window decided first keeps that decision, and the page says so.
   */
  async function decide(
    context: PageContext,
    request: VerifiedRequest,
    input: DecisionInput,
  ): Promise<Response> {
    let person = context.auth.identity
    let at = now()
    let record = await requests.decide(request.id, input, person.id, at)
    if (record.outcome === 'gone') return NOT_FOUND()
    if (record.outcome === 'decided') {
      flashToast(context, { message: ALREADY_DECIDED_TOAST, tone: 'neutral' })
      return backToRequest(request.id)
    }
    let isSent = await sendDecision(request, {
      ...input,
      at,
      by: person.displayName,
      mailedAt: null,
    })
    let toasts = DECIDED_TOASTS[input.kind]
    flashToast(
      context,
      isSent
        ? { message: toasts.sent, tone: 'neutral' }
        : { message: toasts.failed, tone: 'error' },
    )
    return backToRequest(request.id)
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
          let { access } = context.auth.identity
          let param = context.url.searchParams.get('kind')
          let kind =
            param === null
              ? (kinds.find((each) => access.kinds.get(each.id) === 'decides') ?? null)
              : kindById(kinds, param)
          let standing = kind === null ? null : access.kinds.get(kind.id)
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
          if (kind === null || standing !== 'decides') return NOT_FOUND()

          let state = listedStateOf(context.url.searchParams.get('state'))
          let [counts, listed, frame] = await Promise.all([
            requests.countByState(kind.id),
            requests.listByState(kind.id, state),
            frameOf(context),
          ])
          return context.render(
            <ListPage
              counts={counts}
              frame={frame}
              kind={kind}
              noticeTo={kind.id === ACCOUNT_KIND.id ? adminEmail : null}
              requests={listed}
              state={state}
            />,
          )
        },
      },

      show: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await allowedRequest(context, context.params.id)
          return found instanceof Response ? found : requestPage(context, found)
        },
      },

      /* `20k` at its own address; a request that no longer waits has no name to correct. */
      askCorrectName: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await waitingRequest(context, context.params.id)
          if (found instanceof Response) return found
          let { firstName, lastName } = found.request
          return requestPage(context, found, {
            form: { errors: {}, values: { firstName, lastName } },
            kind: 'name',
          })
        },
      },

      /* A name saved as it stood writes nothing and leaves no toast, like _Zrušit_ (`20k`). */
      correctName: {
        middleware: [requireDecider()],
        async handler(context) {
          let found = await allowedRequest(context, context.params.id)
          if (found instanceof Response) return found
          let { id } = found
          let form = parseNameForm(context.get(FormData) as FormData)
          if (hasErrors(form.errors)) {
            /* A request that stopped waiting meanwhile gets no dialog back, as on `GET` (`20k`). */
            if (found.request.state !== 'waiting') {
              flashToast(context, { message: ALREADY_DECIDED_TOAST, tone: 'neutral' })
              return backToRequest(id)
            }
            return requestPage(context, found, { form, kind: 'name' })
          }

          let { firstName, lastName } = form.values
          let correction = await requests.correctName(
            id,
            { firstName, lastName, proposedAddress: proposeAddress(firstName, lastName, domain) },
            context.auth.identity.id,
            now(),
          )
          if (correction.outcome === 'gone') return NOT_FOUND()
          if (correction.outcome === 'corrected') {
            flashToast(context, { message: 'Jméno je opravené.', tone: 'neutral' })
          }
          if (correction.outcome === 'decided') {
            flashToast(context, { message: ALREADY_DECIDED_TOAST, tone: 'neutral' })
          }
          return backToRequest(id)
        },
      },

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
          let found = await allowedRequest(context, context.params.id)
          if (found instanceof Response) return found
          let { id, request } = found
          let { decision } = request
          if (decision === null) return backToRequest(id)
          if (decision.mailedAt !== null) {
            flashToast(context, { message: RESENT_TOASTS[decision.kind], tone: 'neutral' })
            return backToRequest(id)
          }
          let isSent = await sendDecision(request, decision)
          flashToast(
            context,
            isSent
              ? { message: RESENT_TOASTS[decision.kind], tone: 'neutral' }
              : { message: RESEND_FAILED_TOAST, tone: 'error' },
          )
          return backToRequest(id)
        },
      },
    },
  })
}
