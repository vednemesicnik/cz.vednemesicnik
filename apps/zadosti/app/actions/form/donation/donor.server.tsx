import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'
import { STAMP_FIELD } from '@vednemesicnik/ui/public/form-stamp-fields/component.tsx'

import { newFormToken, type RequestCookie } from '../../../auth/request-cookie.server.ts'
import type { DonationStore } from '../../../data/donations.server.ts'
import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import {
  DONATION_FORM_STAMP_PURPOSE,
  type DonationFormErrors,
  type DonationFormValues,
  donationFormValues,
  donationScope,
  donationYears,
  parseDonationForm,
  readDonationForm,
} from '../../../domain/donation-form.ts'
import { MAX_ACCOUNTS } from '../../../domain/public/donation-accounts.ts'
import { DONATION_KIND } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { DONATION_CODE_WORDS } from '../../../mail/code-email.server.ts'
import { donationNoticeEmail } from '../../../mail/donation-notice-email.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import { type CodeFlowDependencies, createCodeFlow } from '../code-flow.server.tsx'
import type { FormRefusal } from '../form-refusal.ts'
import { badRequest, privatePage, seeOther, sentForm } from '../private-answer.ts'
import { DonationPage } from './donation-page.tsx'
import { DonationSentPage } from './sent-page.tsx'

export type DonorDependencies = CodeFlowDependencies & {
  cookie: RequestCookie
  /** The association's domain, without the `@`. */
  domain: string
  donations: Pick<DonationStore, 'find'>
  kindGroups: Pick<KindGroupStore, 'all'>
  mailer: Mailer
  /** `APP_ORIGIN`, for the link in the notice. */
  origin: string
}

type Action = (context: AppContext) => Promise<Response>

/** The actions of the donor's pages, which `createDonationFormController` maps. */
export type DonorActions = ReturnType<typeof createDonor>

/**
 * The donor's pages (`10i`–`10m`): the form at `/form/donation`, the code step, and what the code
 * ends in, on the flow every public form shares (`code-flow.server.tsx`).
 *
 * All of them answer 404 while the kind has no group in Settings: nobody would see the request,
 * and the form would only collect a donor's data. Setting the group opens it.
 */
export function createDonor(dependencies: DonorDependencies) {
  let { cookie, domain, donations, kindGroups, mailer, origin, requests } = dependencies

  async function group(): Promise<string | undefined> {
    return (await kindGroups.all()).get(DONATION_KIND.id)
  }

  function whileOpen(action: Action): Action {
    return async (context) =>
      (await group()) === undefined ? new Response('Not Found', { status: 404 }) : action(context)
  }

  let flow = createCodeFlow(dependencies, {
    cookie,
    emailWords: DONATION_CODE_WORDS,
    kind: DONATION_KIND,
    /*
     * Tells the group a request waits (`11g`). A failure keeps the request and the donor's
     * confirmation; it is only written into the request's history.
     */
    async notify(request, verifiedAt) {
      let [to, donation] = await Promise.all([group(), donations.find(request.id)])
      if (to === undefined || donation === null) return
      let result = await mailer(
        donationNoticeEmail({
          href: origin + routes.admin.requests.show.href({ id: request.id }),
          requestId: request.id,
          to,
          verifiedAt,
          year: donation.year,
        }),
      )
      if (!result.ok) await requests.recordMailFailed(request.id, 'notice', now())
    },
    paths: {
      code: routes.form.donation.code.href(),
      index: routes.form.donation.index.href(),
      resend: routes.form.donation.resend.href(),
      sent: routes.form.donation.sent.href(),
      verify: routes.form.donation.verify.href(),
    },
    stampPurpose: DONATION_FORM_STAMP_PURPOSE,
    async yearOf(request) {
      return (await donations.find(request.id))?.year ?? null
    },
  })

  /** The years offered, with the one the donor chose before New Year took it from them. */
  function yearsToDraw(chosen: number | undefined): readonly number[] {
    let years = donationYears(now())
    return chosen === undefined || years.includes(chosen) ? years : [...years, chosen]
  }

  function formPage(
    context: AppContext,
    props: {
      drawnAt?: string
      errors?: DonationFormErrors
      focusedAccount?: number
      /** The form's one-time key, kept on every answer to the same form (`10g`). */
      formKey: string
      refusal?: FormRefusal
      values: DonationFormValues | null
    },
    status = 200,
  ) {
    return privatePage(
      context,
      <DonationPage
        domain={domain}
        drawnAt={props.drawnAt ?? flow.drawnAt()}
        errors={props.errors ?? {}}
        focusedAccount={props.focusedAccount}
        formKey={props.formKey}
        refusal={props.refusal ?? null}
        values={props.values}
        years={yearsToDraw(props.values?.year)}
      />,
      status,
    )
  }

  /**
   * The form drawn again with an account more or less, for a browser without the runtime
   * (`10j`); `null` for a form that is sent. Nothing is checked, counted or stored, and the form
   * keeps the instant it was first drawn at, so a donor who presses _Pokračovat_ right after is
   * not taken for a bot.
   */
  function withAccountsChanged(context: AppContext): Promise<Response> | Response | null {
    let form = sentForm(context)
    let intent = form.get('intent')
    let removed = typeof intent === 'string' ? /^remove-(\d+)$/.exec(intent) : null
    if (intent !== 'add' && removed === null) return null

    let values = readDonationForm(form, now())
    if (values === null) return badRequest()
    let accounts = [...values.accounts]
    let focusedAccount: number
    if (removed === null) {
      if (accounts.length < MAX_ACCOUNTS) accounts.push('')
      focusedAccount = accounts.length - 1
    } else {
      let index = Number(removed[1])
      if (accounts.length > 1) accounts.splice(index, 1)
      focusedAccount = Math.min(index, accounts.length - 1)
    }
    let stamp = form.get(STAMP_FIELD)
    return formPage(context, {
      drawnAt: typeof stamp === 'string' ? stamp : undefined,
      focusedAccount,
      formKey: flow.formKeyOf(context),
      values: { ...values, accounts },
    })
  }

  return {
    /* `10i`; with an unverified request in the cookie, its values for _Opravit údaje_. */
    index: whileOpen(async (context) => {
      let current = await flow.pendingRequest(context)
      let donation = current === null ? null : await donations.find(current.id)
      return formPage(context, {
        formKey: newFormToken(),
        values:
          current === null || donation === null ? null : donationFormValues(donation, current),
      })
    }),

    create: whileOpen(async (context) => {
      let redrawn = withAccountsChanged(context)
      if (redrawn !== null) return redrawn
      let refused = await flow.refuseBot(context)
      if (refused !== null) return refused
      let parsed = parseDonationForm(sentForm(context), now())
      if (parsed.outcome === 'refused') return badRequest()

      let formKey = flow.formKeyOf(context)
      let resumed = await flow.resume(formKey)
      if (resumed !== null) return resumed

      let { values } = parsed
      if (parsed.outcome === 'invalid') {
        return formPage(context, { errors: parsed.errors, formKey, values }, 422)
      }
      let { donation } = parsed
      let { donor } = donation
      let started = await flow.start(context, formKey, {
        contactEmail: parsed.contactEmail,
        donation,
        firstName: donor.type === 'company' ? null : donor.firstName,
        lastName: donor.type === 'company' ? null : donor.lastName,
        message: parsed.message,
        role: null,
        scope: donationScope(donation),
        source: null,
      })
      if (started instanceof Response) return started
      return formPage(context, { formKey, refusal: started, values }, 429)
    }),

    code: whileOpen(flow.code),
    resend: whileOpen(flow.resend),
    verify: whileOpen(flow.verify),

    /* `10m`, from the cookie the right code wrote; nothing to say without it. */
    sent: whileOpen(async (context) => {
      let value = await flow.outcome(context)
      if (value === null || value.year === undefined) {
        return seeOther(routes.form.donation.index.href())
      }
      return privatePage(
        context,
        <DonationSentPage
          domain={domain}
          email={value.email}
          outcome={
            value.outcome === 'waiting'
              ? { kind: 'waiting', since: value.since ?? '' }
              : { kind: 'sent' }
          }
          year={value.year}
        />,
      )
    }),
  }
}
