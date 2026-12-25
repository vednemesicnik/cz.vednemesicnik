import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { newFormToken, type RequestCookie } from '../../../auth/request-cookie.server.ts'
import type { EnrolmentStore } from '../../../data/enrolments.server.ts'
import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import {
  ENROLMENT_FORM_STAMP_PURPOSE,
  type EnrolmentFormErrors,
  type EnrolmentFormValues,
  parseEnrolmentForm,
} from '../../../domain/enrolment-form.ts'
import { contactEmail, hasErrors } from '../../../domain/request-form.ts'
import { ENROLMENT_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { ENROLMENT_CODE_WORDS } from '../../../mail/code-email.server.ts'
import { enrolmentNoticeEmail } from '../../../mail/enrolment-notice-email.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import { type CodeFlowDependencies, createCodeFlow } from '../code-flow.server.tsx'
import type { FormRefusal } from '../form-refusal.ts'
import { privatePage, seeOther, sentForm } from '../private-answer.ts'
import { EnrolmentPage } from './enrolment-page.tsx'
import { EnrolmentSentPage } from './sent-page.tsx'

export type EnrolleeDependencies = CodeFlowDependencies & {
  cookie: RequestCookie
  /** The association's domain, without the `@`. */
  domain: string
  enrolments: Pick<EnrolmentStore, 'find'>
  /** Whether the deployment takes enrolments at all (`requestKinds`). */
  isTaken: boolean
  kindGroups: Pick<KindGroupStore, 'all'>
  mailer: Mailer
  /** `APP_ORIGIN`, for the link in the notice. */
  origin: string
}

type Action = (context: AppContext) => Promise<Response>

/** The actions of the applicant's pages, which `createEnrolmentFormController` maps. */
export type EnrolleeActions = ReturnType<typeof createEnrollee>

/* A whole class enrols from one school's network within one lesson. */
const FORMS_PER_HOUR = 20

/**
 * The pages somebody asks to join the newsroom on (`10n`–`10p`): the form at `/form/enrolment`,
 * the code step, and what the code ends in, on the flow every public form shares
 * (`code-flow.server.tsx`).
 *
 * All of them answer 404 while the deployment takes no enrolments or the kind has no group in
 * Settings: nobody would see the request, and the form would only collect a phone number. No page
 * says whether the person is on the newsroom's roster, and only the right code says that an
 * enrolment from the address already waits.
 */
export function createEnrollee(dependencies: EnrolleeDependencies) {
  let { cookie, domain, enrolments, isTaken, kindGroups, mailer, origin, requests } = dependencies

  async function group(): Promise<string | undefined> {
    return isTaken ? (await kindGroups.all()).get(ENROLMENT_KIND.id) : undefined
  }

  function whileOpen(action: Action): Action {
    return async (context) =>
      (await group()) === undefined ? new Response('Not Found', { status: 404 }) : action(context)
  }

  let flow = createCodeFlow(dependencies, {
    cookie,
    emailWords: ENROLMENT_CODE_WORDS,
    formsPerHour: FORMS_PER_HOUR,
    kind: ENROLMENT_KIND,
    /*
     * Tells the group an enrolment waits (`11j`). A failure keeps the enrolment and the
     * applicant's confirmation; it is only written into the request's history.
     */
    async notify(request, verifiedAt) {
      let to = await group()
      if (to === undefined) return
      let result = await mailer(
        enrolmentNoticeEmail({
          href: origin + routes.admin.requests.show.href({ id: request.id }),
          requestId: request.id,
          to,
          verifiedAt,
        }),
      )
      if (!result.ok) await requests.recordMailFailed(request.id, 'notice', now())
    },
    paths: {
      code: routes.form.enrolment.code.href(),
      index: routes.form.enrolment.index.href(),
      resend: routes.form.enrolment.resend.href(),
      sent: routes.form.enrolment.sent.href(),
      verify: routes.form.enrolment.verify.href(),
    },
    stampPurpose: ENROLMENT_FORM_STAMP_PURPOSE,
    submitWords: {
      label: 'Odeslat přihlášku',
      noAnswer: tied`Zkuste žádost odeslat znovu. Pokud už čeká na vyřízení, druhá žádost nevznikne.`,
      pendingLabel: tied`Odesílá se přihláška…`,
    },
  })

  function formPage(
    context: AppContext,
    props: {
      errors?: EnrolmentFormErrors
      /** The form's one-time key, kept on every answer to the same form (`10g`). */
      formKey: string
      refusal?: FormRefusal
      values: EnrolmentFormValues | null
    },
    status = 200,
  ) {
    return privatePage(
      context,
      <EnrolmentPage
        domain={domain}
        drawnAt={flow.drawnAt()}
        errors={props.errors ?? {}}
        formKey={props.formKey}
        refusal={props.refusal ?? null}
        values={props.values}
      />,
      status,
    )
  }

  return {
    /* `10n`; with an unverified request in the cookie, its values for _Opravit údaje_. */
    index: whileOpen(async (context) => {
      let current = await flow.pendingRequest(context)
      let enrolment = current === null ? null : await enrolments.find(current.id)
      return formPage(context, {
        formKey: newFormToken(),
        values:
          current === null || enrolment === null
            ? null
            : {
                email: current.contactEmail,
                firstName: current.firstName,
                interest: current.message,
                lastName: current.lastName,
                phone: enrolment.phone,
              },
      })
    }),

    create: whileOpen(async (context) => {
      let refused = await flow.refuseBot(context)
      if (refused !== null) return refused
      let { errors, values } = parseEnrolmentForm(sentForm(context))

      let formKey = flow.formKeyOf(context)
      let resumed = await flow.resume(formKey)
      if (resumed !== null) return resumed

      if (hasErrors(errors)) return formPage(context, { errors, formKey, values }, 422)
      let started = await flow.start(context, formKey, {
        contactEmail: contactEmail(values),
        enrolment: { phone: values.phone },
        firstName: values.firstName,
        lastName: values.lastName,
        message: values.interest,
        role: null,
        scope: '',
        source: null,
      })
      if (started instanceof Response) return started
      return formPage(context, { formKey, refusal: started, values }, 429)
    }),

    code: whileOpen(flow.code),
    resend: whileOpen(flow.resend),
    verify: whileOpen(flow.verify),

    /* `10p`, from the cookie the right code wrote; nothing to say without it. */
    sent: whileOpen(async (context) => {
      let value = await flow.outcome(context)
      if (value === null) return seeOther(routes.form.enrolment.index.href())
      return privatePage(
        context,
        <EnrolmentSentPage
          email={value.email}
          outcome={
            value.outcome === 'waiting'
              ? { kind: 'waiting', since: value.since ?? '' }
              : { kind: 'sent' }
          }
        />,
      )
    }),
  }
}
