import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import type { RequestCookie } from '../../../auth/request-cookie.server.ts'
import { newFormToken } from '../../../auth/request-cookie.server.ts'
import type { UnverifiedRequest } from '../../../data/requests.server.ts'
import { proposeAddress } from '../../../domain/address.ts'
import { type EntrySource, entrySourceOf } from '../../../domain/entry-sources.ts'
import {
  contactEmail,
  FORM_STAMP_PURPOSE,
  type FieldErrors,
  hasErrors,
  parseRequestForm,
  type RequestFormValues,
} from '../../../domain/request-form.ts'
import { ACCOUNT_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { ACCOUNT_CODE_WORDS } from '../../../mail/code-email.server.ts'
import { noticeEmail } from '../../../mail/notice-email.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import { type CodeFlowDependencies, createCodeFlow } from '../code-flow.server.tsx'
import type { FormRefusal } from '../form-refusal.ts'
import { badRequest, privatePage, seeOther, sentForm } from '../private-answer.ts'
import { RequestPage } from './request-page.tsx'
import { SentPage } from './sent-page.tsx'

export type ApplicantDependencies = CodeFlowDependencies & {
  /** `ADMIN_EMAIL`, where the notice of a new request goes. */
  adminEmail: string
  cookie: RequestCookie
  /** The association's domain, without the `@`. */
  domain: string
  mailer: Mailer
  /** `APP_ORIGIN`, for the link in the notice. */
  origin: string
}

/** The actions of the applicant's pages, which `createRequestController` maps. */
export type Applicant = ReturnType<typeof createApplicant>

/**
 * The applicant's pages (`10a`–`10e`): the form at `/form/account`, the code step, and what the
 * code ends in, on the flow every public form shares (`code-flow.server.tsx`).
 */
export function createApplicant(dependencies: ApplicantDependencies) {
  let { adminEmail, cookie, domain, mailer, origin, requests } = dependencies

  function proposedAddress({ firstName, lastName }: UnverifiedRequest): string | null {
    return proposeAddress(firstName, lastName, domain)
  }

  let flow = createCodeFlow(dependencies, {
    cookie,
    emailWords: ACCOUNT_CODE_WORDS,
    kind: ACCOUNT_KIND,
    /*
     * Tells the administrator a request waits (`11b`). A failure keeps the request and the
     * applicant's confirmation; it is only written into the request's history (`20l`).
     */
    async notify(request, verifiedAt) {
      let result = await mailer(
        noticeEmail({
          href: origin + routes.admin.requests.show.href({ id: request.id }),
          request: {
            ...request,
            proposedAddress: proposedAddress(request),
            role: request.role ?? 'member',
            verifiedAt,
          },
          to: adminEmail,
        }),
      )
      if (!result.ok) await requests.recordMailFailed(request.id, 'notice', now())
    },
    paths: {
      code: routes.form.account.code.href(),
      index: routes.form.account.index.href(),
      resend: routes.form.account.resend.href(),
      sent: routes.form.account.sent.href(),
      verify: routes.form.account.verify.href(),
    },
    proposedAddress,
    stampPurpose: FORM_STAMP_PURPOSE,
  })

  function formPage(
    context: AppContext,
    props: {
      errors?: FieldErrors
      /** The form's one-time key, kept on every answer to the same form (`10g`). */
      formKey: string
      refusal?: FormRefusal | null
      source: EntrySource | null
      values: RequestFormValues | null
    },
    status = 200,
  ) {
    return privatePage(
      context,
      <RequestPage
        domain={domain}
        drawnAt={flow.drawnAt()}
        errors={props.errors ?? {}}
        formKey={props.formKey}
        refusal={props.refusal ?? null}
        source={props.source}
        values={props.values}
      />,
      status,
    )
  }

  return {
    /* `10a`; with an unverified request in the cookie, its values for _Opravit údaje_. */
    async home(context: AppContext) {
      let current = await flow.pendingRequest(context)
      return formPage(context, {
        formKey: newFormToken(),
        source: entrySourceOf(context.url.searchParams.get('from') ?? current?.source),
        values:
          current === null
            ? null
            : {
                email: current.contactEmail,
                firstName: current.firstName,
                lastName: current.lastName,
                message: current.message,
                role: current.role ?? 'member',
              },
      })
    },

    async create(context: AppContext) {
      let refused = await flow.refuseBot(context)
      if (refused !== null) return refused
      let form = sentForm(context)
      let parsed = parseRequestForm(form, domain)
      if (parsed.refused) return badRequest()

      let formKey = flow.formKeyOf(context)
      let resumed = await flow.resume(formKey)
      if (resumed !== null) return resumed

      let from = form.get('from')
      let source = entrySourceOf(typeof from === 'string' ? from : null)
      let { errors, values } = parsed
      if (hasErrors(errors)) return formPage(context, { errors, formKey, source, values }, 422)

      let started = await flow.start(context, formKey, {
        contactEmail: contactEmail(values),
        firstName: values.firstName,
        lastName: values.lastName,
        message: values.message,
        role: values.role,
        scope: '',
        source: source?.key ?? null,
      })
      if (started instanceof Response) return started
      return formPage(context, { formKey, refusal: started, source, values }, 429)
    },

    code: flow.code,
    resend: flow.resend,
    verify: flow.verify,

    /* `10c` or `10d`, from the cookie the right code wrote; nothing to say without it. */
    async sent(context: AppContext) {
      let value = await flow.outcome(context)
      if (value === null) return seeOther(routes.form.account.index.href())
      return privatePage(
        context,
        <SentPage
          email={value.email}
          outcome={
            value.outcome === 'waiting'
              ? { kind: 'waiting', since: value.since ?? '' }
              : { kind: 'sent' }
          }
          source={entrySourceOf(value.source)}
        />,
      )
    },
  }
}
