import type { RemixNode } from 'remix/component'
import { clientAddress } from '@vednemesicnik/server-kit/client-address.ts'
import { isPersonsSend, signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import type { RequestCookie, RequestCookieValue } from '../../../auth/request-cookie.server.ts'
import { newFormToken } from '../../../auth/request-cookie.server.ts'
import { type Limit, type LimitStore, WHOLE_APP } from '../../../data/limits.server.ts'
import {
  isCodeUsable,
  type RequestStore,
  type UnverifiedRequest,
} from '../../../data/requests.server.ts'
import { proposeAddress } from '../../../domain/address.ts'
import {
  CODE_ATTEMPTS,
  CODE_LENGTH,
  codeMatches,
  hashSecret,
  newCode,
  normalizeCodeInput,
} from '../../../domain/code.ts'
import { type EntrySource, entrySourceOf } from '../../../domain/entry-sources.ts'
import {
  contactEmail,
  FORM_STAMP_PURPOSE,
  type FieldErrors,
  hasErrors,
  parseRequestForm,
  type RequestFormValues,
} from '../../../domain/request-form.ts'
import { calendarDate, clockTime, now } from '../../../domain/time.ts'
import type { Environment } from '../../../environment.server.ts'
import { codeEmail } from '../../../mail/code-email.server.ts'
import { noticeEmail } from '../../../mail/notice-email.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import { type CodeState, CodePage } from './code-page.tsx'
import { type FormRefusal, RequestPage } from './request-page.tsx'
import { SentPage } from './sent-page.tsx'

const HOUR = Temporal.Duration.from({ hours: 1 })

/** Product § Limits: forms from one IP address, codes to one address. */
const FORM_LIMIT: Limit = { cap: 10, window: HOUR }
const CODE_LIMIT: Limit = { cap: 3, window: HOUR }

/** The shape `newFormToken()` gives: 32 bytes, base64url. Anything else is no key. */
const FORM_KEY = /^[\w-]{43}$/

export type ApplicantDependencies = {
  /** `ADMIN_EMAIL`, where the notice of a new request goes. */
  adminEmail: string
  cookie: RequestCookie
  /** The association's domain, without the `@`. */
  domain: string
  environment: Environment
  /** `SESSION_SECRET`'s values, which sign the instant the form was drawn. */
  formSecrets: readonly string[]
  limits: LimitStore
  mailer: Mailer
  /** `PUBLIC_MAIL_PER_DAY`: the e-mails the public page may start in any 24 hours. */
  mailPerDay: number
  /** `APP_ORIGIN`, for the link in the notice. */
  origin: string
  requests: RequestStore
}

/* Nothing of the applicant's pages is kept by a browser or a proxy: each carries a name and an
   address, and the code step is bound to one browser. */
const NO_STORE = { 'Cache-Control': 'no-store' }

function seeOther(location: string, setCookie?: string): Response {
  let headers = new Headers({ ...NO_STORE, Location: location })
  if (setCookie !== undefined) headers.set('Set-Cookie', setCookie)
  return new Response(null, { headers, status: 303 })
}

function page(context: AppContext, node: RemixNode, status = 200, setCookie?: string) {
  let headers = new Headers(NO_STORE)
  if (setCookie !== undefined) headers.set('Set-Cookie', setCookie)
  return context.render(node, { headers, status })
}

function formField(context: AppContext, name: string): string | null {
  let value = (context.get(FormData) as FormData).get(name)
  return typeof value === 'string' ? value : null
}

/** The actions of the applicant's pages, which `createHomeController` and `createRequestController` map. */
export type Applicant = ReturnType<typeof createApplicant>

/**
 * The applicant's pages (`10a`–`10e`): the form at `/form/account`, the code step, and what the code ends in.
 * No sign-in and no session; the cookie `zadosti_request` is the browser's place in the flow.
 *
 * Until the right code, nothing here depends on whether a request from the address is already
 * waiting: the same limits, the same e-mail, the same code step (`10d`).
 */
export function createApplicant(dependencies: ApplicantDependencies) {
  let { adminEmail, cookie, domain, environment, formSecrets, limits, mailer, origin, requests } =
    dependencies
  let mailCap: Limit = {
    cap: dependencies.mailPerDay,
    window: Temporal.Duration.from({ hours: 24 }),
  }

  /** The unverified request the cookie's token is bound to, with the cookie's value. */
  async function pending(request: Request) {
    let value = await cookie.read(request)
    if (value === null || !('token' in value)) return null
    let unverified = await requests.findUnverified(hashSecret(value.token))
    return unverified === null ? null : { cookie: value, request: unverified }
  }

  /**
   * Where a browser goes whose request is no longer waiting for its code: to what the code ended
   * in, when its answer was lost on the way (`10g`), else back to the form. The cookie holds the
   * outcome when the redirect arrived and the page after it did not, or still the token when
   * nothing arrived.
   */
  async function noLongerPending(request: Request): Promise<Response> {
    let value = await cookie.read(request)
    if (value !== null && 'outcome' in value) return seeOther(routes.form.account.sent.href())
    let kept =
      value === null || !('token' in value)
        ? null
        : await requests.findOutcome(hashSecret(value.token), now())
    if (kept === null) return seeOther(routes.form.account.index.href())
    return seeOther(
      routes.form.account.sent.href(),
      await cookie.write({
        email: kept.email,
        outcome: kept.outcome,
        ...(kept.outcome === 'waiting' ? { since: calendarDate(kept.since) } : {}),
        source: kept.source,
      }),
    )
  }

  /** Sends a code that is already committed, and marks it sent when the mail service took it. */
  async function sendCode(code: string, codeId: string, to: string) {
    let result = await mailer(codeEmail({ code, codeId, to }))
    if (result.ok) await requests.markSent(codeId, now())
    else await requests.markSendFailed(codeId, now())
    return result.ok
  }

  /**
   * Tells the administrator a request waits (`11b`). A failure keeps the request and the
   * applicant's confirmation; it is only written into the request's history (`20l`).
   */
  async function sendNotice(
    request: UnverifiedRequest,
    proposedAddress: string | null,
    verifiedAt: Temporal.Instant,
  ) {
    let result = await mailer(
      noticeEmail({
        href: origin + routes.admin.requests.show.href({ id: request.id }),
        request: { ...request, proposedAddress, verifiedAt },
        to: adminEmail,
      }),
    )
    if (!result.ok) await requests.recordMailFailed(request.id, 'notice', now())
  }

  /**
   * A place under the address's limit and under the daily cap, or why there is none. The
   * address's goes first: its refusal says when to come back.
   */
  async function reserveCode(email: string, at: Temporal.Instant): Promise<FormRefusal | null> {
    if (!(await limits.reserve('code', email, CODE_LIMIT, at))) {
      let free = await limits.nextFreeAt('code', email, CODE_LIMIT, at)
      return { at: clockTime(free), kind: 'address' }
    }
    if (!(await limits.reserve('public_mail', WHOLE_APP, mailCap, at))) {
      return { kind: 'daily-cap' }
    }
    return null
  }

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
    return page(
      context,
      <RequestPage
        domain={domain}
        drawnAt={signFormStamp(FORM_STAMP_PURPOSE, formSecrets, now())}
        errors={props.errors ?? {}}
        formKey={props.formKey}
        refusal={props.refusal ?? null}
        source={props.source}
        values={props.values}
      />,
      status,
    )
  }

  async function codeStateOf(unverified: UnverifiedRequest, at: Temporal.Instant) {
    let code = await requests.currentCode(unverified.id)
    return {
      code,
      /* Only a code the mail service refused is said to have failed; one still on its way, as
         when the same form is sent again meanwhile, went as far as the applicant can tell. */
      isUnsent: (code?.sendFailedAt ?? null) !== null,
      state: code !== null && isCodeUsable(code, at) ? 'ready' : 'spent',
    } as const
  }

  return {
    /* `10a`; with an unverified request in the cookie, its values for _Opravit údaje_. */
    async home(context: AppContext) {
      let current = await pending(context.request)
      let from = context.url.searchParams.get('from') ?? current?.request.source
      return formPage(context, {
        formKey: newFormToken(),
        source: entrySourceOf(from),
        values:
          current === null
            ? null
            : {
                email: current.request.contactEmail,
                firstName: current.request.firstName,
                role: current.request.role,
                lastName: current.request.lastName,
                message: current.request.message,
              },
      })
    },

    async create(context: AppContext) {
      let form = context.get(FormData) as FormData
      /* The honeypot goes before anything else, the field checks and the form key included: what a
         bot sends is neither counted nor stored. It is answered as a sent form is, a cookie of the
         same shape included; the token matches no request, so the code step leads back to the form as for a
         request that is gone. */
      if (!isPersonsSend(form, FORM_STAMP_PURPOSE, formSecrets, now())) {
        return seeOther(
          routes.form.account.code.href(),
          await cookie.write({ token: newFormToken() }),
        )
      }
      let parsed = parseRequestForm(form, domain)
      // Only a forged form sends a field over its limit: refused before anything is stored.
      if (parsed.refused) return new Response('Bad Request', { headers: NO_STORE, status: 400 })

      /* The same form sent again, after an answer lost on the way (`10g`): its first send's
         request, whose code already went, under no second place in the limits. Edited fields
         change nothing; the code step shows where the code went. */
      let sentKey = formField(context, 'formKey')
      let formKey = sentKey !== null && FORM_KEY.test(sentKey) ? sentKey : null
      if (formKey !== null) {
        let token = newFormToken()
        let resumed = await requests.resumeByFormKey(hashSecret(formKey), hashSecret(token))
        if (resumed !== null) {
          return seeOther(routes.form.account.code.href(), await cookie.write({ token }))
        }
      }
      // A send without a usable key gets one of its own, which the form drawn after a refusal carries.
      let key = formKey ?? newFormToken()

      let source = entrySourceOf(formField(context, 'from'))
      let { errors, values } = parsed
      if (hasErrors(errors)) return formPage(context, { errors, formKey: key, source, values }, 422)

      let at = now()
      let email = contactEmail(values)
      let refusal: FormRefusal | null = (await limits.reserve(
        'form',
        clientAddress(context.request, environment),
        FORM_LIMIT,
        at,
      ))
        ? await reserveCode(email, at)
        : { kind: 'network' }
      if (refusal !== null) {
        return formPage(context, { formKey: key, refusal, source, values }, 429)
      }

      let previous = await cookie.read(context.request)
      let token = newFormToken()
      let code = newCode()
      let created = await requests.createUnverified(
        {
          codeHash: hashSecret(code),
          contactEmail: email,
          firstName: values.firstName,
          formKeyHash: hashSecret(key),
          role: values.role,
          lastName: values.lastName,
          message: values.message,
          replacesTokenHash:
            previous !== null && 'token' in previous ? hashSecret(previous.token) : null,
          source: source?.key ?? null,
          tokenHash: hashSecret(token),
        },
        at,
      )
      if (created === null) {
        let resumed = await requests.resumeByFormKey(hashSecret(key), hashSecret(token))
        if (resumed === null) return seeOther(routes.form.account.index.href())
        return seeOther(routes.form.account.code.href(), await cookie.write({ token }))
      }

      // After the commit: an e-mail never announces a code the database does not hold.
      await sendCode(code, created.codeId, email)
      return seeOther(routes.form.account.code.href(), await cookie.write({ token }))
    },

    /* `10b`. Without a request of its own the browser has nothing to enter a code for. */
    async code(context: AppContext) {
      let current = await pending(context.request)
      if (current === null) return noLongerPending(context.request)

      let { isUnsent, state } = await codeStateOf(current.request, now())
      let notice: 'resent' | 'unsent' | null = isUnsent
        ? 'unsent'
        : current.cookie.notice === 'resent'
          ? 'resent'
          : null
      // The callout is said once: a reload no longer claims a new code is on its way.
      let setCookie =
        current.cookie.notice === undefined
          ? undefined
          : await cookie.write({ token: current.cookie.token })

      return page(
        context,
        <CodePage
          email={current.request.contactEmail}
          notice={notice}
          resendRefusal={null}
          state={{ kind: state }}
        />,
        200,
        setCookie,
      )
    },

    async verify(context: AppContext) {
      let current = await pending(context.request)
      if (current === null) return noLongerPending(context.request)

      // Like a field of the form over its limit: refused before anything is stored.
      let typed = formField(context, 'code') ?? ''
      if (normalizeCodeInput(typed).length > CODE_LENGTH) {
        return new Response('Bad Request', { headers: NO_STORE, status: 400 })
      }

      let at = now()
      let { code, isUnsent } = await codeStateOf(current.request, at)
      let email = current.request.contactEmail
      let notice = isUnsent ? ('unsent' as const) : null
      // The attempt is taken before the comparison, so codes sent at once share none.
      let attempt = code === null ? null : await requests.takeAttempt(code.id, at)
      // A newer code was asked for in the meantime: the step shows it ready, as after a resend.
      if (
        code !== null &&
        attempt === null &&
        (await requests.currentCode(current.request.id))?.id !== code.id
      ) {
        return seeOther(routes.form.account.code.href())
      }
      if (code === null || attempt === null) {
        return page(
          context,
          <CodePage email={email} notice={notice} resendRefusal={null} state={{ kind: 'spent' }} />,
          422,
        )
      }

      if (!codeMatches(typed, code.codeHash)) {
        let remaining = CODE_ATTEMPTS - attempt
        let wrong: CodeState = remaining > 0 ? { kind: 'wrong', remaining } : { kind: 'spent' }
        return page(
          context,
          <CodePage email={email} notice={notice} resendRefusal={null} state={wrong} />,
          422,
        )
      }

      let { firstName, lastName } = current.request
      let proposedAddress = proposeAddress(firstName, lastName, domain)
      let verification = await requests.verify(current.request, code.id, proposedAddress, at, {
        source: current.request.source,
        tokenHash: hashSecret(current.cookie.token),
      })
      if (verification.outcome === 'gone') return seeOther(routes.form.account.index.href())
      if (verification.outcome === 'stale') return seeOther(routes.form.account.code.href())
      // After the commit, and only for the submit that verified it: one notice per request.
      if (verification.outcome === 'sent' && verification.isNew) {
        await sendNotice(current.request, proposedAddress, verification.verifiedAt)
      }
      let outcome: RequestCookieValue =
        verification.outcome === 'sent'
          ? { email, outcome: 'sent', source: current.request.source }
          : {
              email,
              outcome: 'waiting',
              since: calendarDate(verification.since),
              source: current.request.source,
            }
      return seeOther(routes.form.account.sent.href(), await cookie.write(outcome))
    },

    /* _Poslat nový kód_: under the same limits as the form, and only the newest code counts. */
    async resend(context: AppContext) {
      let current = await pending(context.request)
      if (current === null) return noLongerPending(context.request)

      let at = now()
      let email = current.request.contactEmail
      let refusal = await reserveCode(email, at)
      if (refusal !== null) {
        let { isUnsent, state } = await codeStateOf(current.request, at)
        return page(
          context,
          <CodePage
            email={email}
            notice={isUnsent ? 'unsent' : null}
            resendRefusal={refusal}
            state={{ kind: state }}
          />,
          429,
        )
      }

      let code = newCode()
      let codeId = await requests.addCode(current.request.id, hashSecret(code), at)
      let isSent = await sendCode(code, codeId, email)
      return seeOther(
        routes.form.account.code.href(),
        await cookie.write(
          isSent
            ? { notice: 'resent', token: current.cookie.token }
            : { token: current.cookie.token },
        ),
      )
    },

    /* `10c` or `10d`, from the cookie the right code wrote; nothing to say without it. */
    async sent(context: AppContext) {
      let value = await cookie.read(context.request)
      if (value === null || !('outcome' in value)) return seeOther(routes.form.account.index.href())
      return page(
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
