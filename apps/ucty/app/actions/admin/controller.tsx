import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { ADMINISTRATOR_SESSION_KEY, REFUSED_EMAIL_SESSION_KEY } from '../../auth/session.server.ts'
import { SIGN_IN_REFUSALS } from '../../auth/sign-in.ts'
import type {
  Decision,
  DecisionInput,
  RequestStore,
  VerifiedRequest,
} from '../../data/requests.server.ts'
import { proposeAddress } from '../../domain/address.ts'
import { parseDeclineForm, parseDoneForm } from '../../domain/decision-form.ts'
import { hasErrors, parseNameForm } from '../../domain/request-form.ts'
import { listedStateOf } from '../../domain/request-state.ts'
import { now } from '../../domain/time.ts'
import { decisionEmail } from '../../mail/decision-email.server.ts'
import { requireAdministrator, type SignedInAdministrator } from '../../middleware/auth.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'
import type { PageToast } from '../../ui/layout/component.tsx'
import { ListPage } from './requests/list-page.tsx'
import { type RequestDialog, RequestPage } from './requests/request-page.tsx'
import { SettingsPage } from './settings-page.tsx'
import { SignInPage } from './sign-in-page.tsx'

export type AdminControllerDependencies = {
  /** The administrator and the notice address, from the deployment. */
  adminEmail: string
  /** Without the `@`. */
  domain: string
  /** The mail service of `oznameni@`, for the e-mail about a decision. */
  mailer: Mailer
  requests: RequestStore
}

/* The one-line report a page leaves for the next one, read once (`20l`, `20n`, `20p`). */
const TOAST_SESSION_KEY = 'toast'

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
function requestIdOf(value: string | undefined): number | null {
  if (value === undefined || !/^[1-9][0-9]{0,15}$/.test(value)) return null
  let id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}

/** What a page of a signed-in administrator draws with, whatever its route's params. */
type PageContext = Pick<AppContext, 'get' | 'render'> & {
  auth: { identity: SignedInAdministrator }
}

/** Leaves a report for the page the redirect lands on. */
function flashToast(context: Pick<AppContext, 'get'>, toast: PageToast): void {
  context.get(Session).flash(TOAST_SESSION_KEY, toast)
}

/** Picks up the report the previous request left, before the page is drawn. */
function takeToast(context: PageContext): PageToast | undefined {
  let session = context.get(Session)
  let toast: unknown = session.get(TOAST_SESSION_KEY)
  if (toast !== undefined) session.unset(TOAST_SESSION_KEY)
  if (typeof toast !== 'object' || toast === null) return undefined
  let { message, tone } = toast as Record<string, unknown>
  return typeof message === 'string' && (tone === 'error' || tone === 'neutral')
    ? { message, tone }
    : undefined
}

function backToRequest(id: number): Response {
  return redirect(routes.admin.request.href({ id: String(id) }), 303)
}

/**
 * The administrators' pages: the requests' list (`20b`), one request (`20c`), the correction of
 * its name (`20k`), its decision (`20d`, `20e`) and _Poslat znovu_ (`20p`), the sign-in (`20a`),
 * the sign-out and Settings (`20f`). Google's sign-in and its return have a controller of their
 * own (`google/controller.tsx`).
 */
export default function createAdminController({
  adminEmail,
  domain,
  mailer,
  requests,
}: AdminControllerDependencies) {
  /** One request's page, with a dialog over it when one stands at its address. */
  async function requestPage(context: PageContext, id: number, dialog?: RequestDialog) {
    let request = await requests.findVerified(id)
    if (request === null) return NOT_FOUND()
    let [history, counts] = await Promise.all([requests.history(id), requests.countByState()])
    return context.render(
      <RequestPage
        administrator={context.auth.identity}
        dialog={dialog}
        history={history}
        request={request}
        toast={dialog === undefined ? takeToast(context) : undefined}
        waiting={counts.waiting}
      />,
      { status: dialog !== undefined && hasErrors(dialog.form.errors) ? 422 : 200 },
    )
  }

  /**
   * The request a dialog of `20d`, `20e` or `20k` stands over, while it waits. Answers a response
   * instead: 404 for none, and the request's page once it was decided.
   */
  async function waitingRequest(
    param: string | undefined,
  ): Promise<{ id: number; request: VerifiedRequest } | Response> {
    let id = requestIdOf(param)
    let request = id === null ? null : await requests.findVerified(id)
    if (id === null || request === null) return NOT_FOUND()
    if (request.state !== 'waiting') return backToRequest(id)
    return { id, request }
  }

  /**
   * The request a decision is posted for. One decided meanwhile keeps its decision: back to its
   * page with a toast that says so, as `decide` does when the write loses the race.
   */
  async function waitingDecision(
    context: PageContext & { params: { id?: string } },
  ): Promise<{ id: number; request: VerifiedRequest } | Response> {
    let found = await waitingRequest(context.params.id)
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
    request: Pick<VerifiedRequest, 'contactEmail' | 'id'>,
    decision: Decision,
  ): Promise<boolean> {
    let result = await mailer(
      decisionEmail({
        replyTo: adminEmail,
        request: { contactEmail: request.contactEmail, decision, id: request.id },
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
    let administrator = context.auth.identity
    let at = now()
    let record = await requests.decide(request.id, input, administrator.id, at)
    if (record.outcome === 'gone') return NOT_FOUND()
    if (record.outcome === 'decided') {
      flashToast(context, { message: ALREADY_DECIDED_TOAST, tone: 'neutral' })
      return backToRequest(request.id)
    }
    let isSent = await sendDecision(request, {
      ...input,
      at,
      by: administrator.displayName,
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

  return createController(routes.admin, {
    actions: {
      index: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let state = listedStateOf(context.url.searchParams.get('state'))
          let [counts, listed] = await Promise.all([
            requests.countByState(),
            requests.listByState(state),
          ])
          return context.render(
            <ListPage
              administrator={context.auth.identity}
              adminEmail={adminEmail}
              counts={counts}
              requests={listed}
              state={state}
            />,
          )
        },
      },

      request: {
        middleware: [requireAdministrator()],
        handler(context) {
          let id = requestIdOf(context.params.id)
          return id === null ? NOT_FOUND() : requestPage(context, id)
        },
      },

      /* `20k` at its own address; a request that no longer waits has no name to correct. */
      nameDialog: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let found = await waitingRequest(context.params.id)
          if (found instanceof Response) return found
          let { firstName, lastName } = found.request
          return requestPage(context, found.id, {
            form: { errors: {}, values: { firstName, lastName } },
            kind: 'name',
          })
        },
      },

      /* A name saved as it stood writes nothing and leaves no toast, like _Zrušit_ (`20k`). */
      correctName: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let id = requestIdOf(context.params.id)
          if (id === null) return NOT_FOUND()
          let form = parseNameForm(context.get(FormData) as FormData)
          if (hasErrors(form.errors)) {
            /* A request that stopped waiting meanwhile gets no dialog back, as on `GET` (`20k`). */
            let request = await requests.findVerified(id)
            if (request === null) return NOT_FOUND()
            if (request.state !== 'waiting') {
              flashToast(context, { message: ALREADY_DECIDED_TOAST, tone: 'neutral' })
              return backToRequest(id)
            }
            return requestPage(context, id, { form, kind: 'name' })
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

      /* `20d`, the field filled with the proposed address, or empty without one (`20m`). */
      doneDialog: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let found = await waitingRequest(context.params.id)
          if (found instanceof Response) return found
          return requestPage(context, found.id, {
            domain,
            form: { errors: {}, values: { createdAddress: found.request.proposedAddress ?? '' } },
            kind: 'done',
          })
        },
      },

      markDone: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let found = await waitingDecision(context)
          if (found instanceof Response) return found
          let form = parseDoneForm(context.get(FormData) as FormData, domain)
          if (hasErrors(form.errors))
            return requestPage(context, found.id, { domain, form, kind: 'done' })
          return decide(context, found.request, {
            createdAddress: form.values.createdAddress,
            kind: 'done',
          })
        },
      },

      /* `20e`, with an empty reason. */
      declineDialog: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let found = await waitingRequest(context.params.id)
          if (found instanceof Response) return found
          return requestPage(context, found.id, {
            form: { errors: {}, values: { reason: '' } },
            kind: 'decline',
          })
        },
      },

      decline: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let found = await waitingDecision(context)
          if (found instanceof Response) return found
          let form = parseDeclineForm(context.get(FormData) as FormData)
          if (hasErrors(form.errors)) {
            return requestPage(context, found.id, { form, kind: 'decline' })
          }
          return decide(context, found.request, { kind: 'declined', reason: form.values.reason })
        },
      },

      /*
       * `20p`: only a decided request whose e-mail did not go sends it. One another window sent
       * meanwhile reports it as sent, since the applicant has it; a waiting one does nothing.
       */
      resendMail: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let id = requestIdOf(context.params.id)
          let request = id === null ? null : await requests.findVerified(id)
          if (id === null || request === null) return NOT_FOUND()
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

      signIn(context) {
        let params = context.url.searchParams
        let redirectTo = localPath(params.get('redirectTo'))
        let errorParam = params.get('error')
        let error = SIGN_IN_REFUSALS.find((code) => code === errorParam)

        // Somebody already in has nothing to do here, unless there is a refusal to read.
        if (context.auth.ok && error === undefined) {
          return redirect(redirectTo ?? routes.admin.index.href(), 303)
        }

        let refusedEmail = context.get(Session).get(REFUSED_EMAIL_SESSION_KEY)
        return context.render(
          <SignInPage
            domain={domain}
            error={error}
            redirectTo={redirectTo}
            refusedEmail={typeof refusedEmail === 'string' ? refusedEmail : undefined}
          />,
        )
      },

      /** The id is rotated, so the old one cannot be replayed, and its row goes with it. */
      signOut(context) {
        let session = context.get(Session)
        session.unset(ADMINISTRATOR_SESSION_KEY)
        session.regenerateId(true)
        return redirect(routes.admin.signIn.href(), 303)
      },

      settings: {
        middleware: [requireAdministrator()],
        async handler(context) {
          let { waiting } = await requests.countByState()
          return context.render(
            <SettingsPage
              administrator={context.auth.identity}
              adminEmail={adminEmail}
              waiting={waiting}
            />,
          )
        },
      },
    },
  })
}
