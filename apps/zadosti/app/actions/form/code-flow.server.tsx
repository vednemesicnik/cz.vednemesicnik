import { clientAddress } from '@vednemesicnik/server-kit/client-address.ts'
import { isPersonsSend, signFormStamp } from '@vednemesicnik/server-kit/form-stamp.server.ts'
import type { Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import {
  newFormToken,
  type RequestCookie,
  type RequestCookieValue,
} from '../../auth/request-cookie.server.ts'
import { type Limit, type LimitStore, WHOLE_APP } from '../../data/limits.server.ts'
import type { AddressProof } from '../../data/memberships.server.ts'
import {
  isCodeUsable,
  type NewUnverifiedRequest,
  type RequestStore,
  type UnverifiedRequest,
} from '../../data/requests.server.ts'
import {
  CODE_ATTEMPTS,
  CODE_LENGTH,
  codeMatches,
  hashSecret,
  newCode,
  normalizeCodeInput,
} from '../../domain/code.ts'
import type { RequestKind } from '../../domain/request-kinds.ts'
import { calendarDate, clockTime, now } from '../../domain/time.ts'
import type { Environment } from '../../environment.server.ts'
import { codeEmail, type CodeEmailWords } from '../../mail/code-email.server.ts'
import type { AppContext } from '../../router.ts'
import { type CodePaths, type CodeState, type CodeSubmitWords, CodePage } from './code-page.tsx'
import type { FormRefusal } from './form-refusal.ts'
import { badRequest, privatePage, seeOther, sentForm } from './private-answer.ts'

const HOUR = Temporal.Duration.from({ hours: 1 })

/** Product § Limits: forms from one IP address, codes to one address. */
const FORMS_PER_HOUR = 10
const CODE_LIMIT: Limit = { cap: 3, window: HOUR }

/** The shape `newFormToken()` gives: 32 bytes, base64url. Anything else is no key. */
const FORM_KEY = /^[\w-]{43}$/

/** What every kind's public form runs on. */
export type CodeFlowDependencies = {
  environment: Environment
  /** `SESSION_SECRET`'s values, which sign the instant the form was drawn. */
  formSecrets: readonly string[]
  limits: LimitStore
  mailer: Mailer
  /** `PUBLIC_MAIL_PER_DAY`: the e-mails the public pages may start in any 24 hours. */
  mailPerDay: number
  requests: RequestStore
}

/** What the right code does for a kind whose request it only proves the address of. */
export type AddressProver = {
  /** Whether the code was entered already, so the code step has nothing more to ask. */
  isProven(request: UnverifiedRequest): Promise<boolean>
  /** The step after the code. */
  path: string
  prove(
    request: UnverifiedRequest,
    codeId: string,
    at: Temporal.Instant,
    keepFor: { tokenHash: string },
  ): Promise<AddressProof>
}

/** What one kind's form says and does on the way. */
export type CodeFlowKind = CodeFlowWords &
  (
    | {
        /** Tells the deciders that a request waits, once the right code was entered. */
        notify(request: UnverifiedRequest, verifiedAt: Temporal.Instant): Promise<void>
        prover?: undefined
      }
    /** The code sends nothing: the applicant goes on to another step. */
    | { notify?: undefined; prover: AddressProver }
  )

type CodeFlowWords = {
  /** The browser's place in this form, a cookie of its own. */
  cookie: RequestCookie
  emailWords: CodeEmailWords
  /**
   * The most forms one IP address may send in an hour, `FORMS_PER_HOUR` unless given. The forms
   * of every kind are one count, which each kind holds against its own number.
   */
  formsPerHour?: number
  kind: RequestKind
  paths: CodePaths & { sent: string }
  /** The address proposed to the deciders of an account. */
  proposedAddress?(request: UnverifiedRequest): string | null
  /** What the form's stamp is signed for, so no other form's stamp passes. */
  stampPurpose: string
  /** The code step's button, _Odeslat žádost_ unless given. */
  submitWords?: CodeSubmitWords
  /** The year a donation confirmation is asked for, which the last page names. */
  yearOf?(request: UnverifiedRequest): Promise<number | null>
}

/** A request the form asks for, before the flow gives it its secrets. */
export type FormRequest = Omit<
  NewUnverifiedRequest,
  'codeHash' | 'formKeyHash' | 'kind' | 'replacesTokenHash' | 'tokenHash'
>

export type CodeFlow = ReturnType<typeof createCodeFlow>

/**
 * What the public forms share (`10a`–`10d`, `10g`): the honeypot, the limits, the code e-mail and
 * its step, the form sent twice, and the cookie that is the browser's place in it. No sign-in and
 * no session. A form's own fields, pages and notice are the kind's.
 *
 * Until the right code, nothing here depends on whether a request from the address is already
 * waiting: the same limits, the same e-mail, the same code step (`10d`).
 */
export function createCodeFlow(
  { environment, formSecrets, limits, mailer, mailPerDay, requests }: CodeFlowDependencies,
  form: CodeFlowKind,
) {
  let { cookie, kind, paths, submitWords } = form
  let formLimit: Limit = { cap: form.formsPerHour ?? FORMS_PER_HOUR, window: HOUR }
  let mailCap: Limit = { cap: mailPerDay, window: Temporal.Duration.from({ hours: 24 }) }

  /** The unverified request the cookie's token is bound to, with the cookie's value. */
  async function pending(request: Request) {
    let value = await cookie.read(request)
    if (value === null || !('token' in value)) return null
    let unverified = await requests.findUnverified(hashSecret(value.token), kind.id)
    return unverified === null ? null : { cookie: value, request: unverified }
  }

  /**
   * Where a browser goes whose request is no longer waiting for its code: to what the code ended
   * in, when its answer was lost on the way (`10g`), else back to the form. The cookie holds the
   * outcome when the redirect arrived and the page after it did not, or still the token when
   * nothing arrived.
   *
   * @param formPath The form, with what it says to somebody who comes back to it this way.
   */
  async function noLongerPending(request: Request, formPath = paths.index): Promise<Response> {
    let value = await cookie.read(request)
    if (value !== null && 'outcome' in value) return seeOther(paths.sent)
    let kept =
      value === null || !('token' in value)
        ? null
        : await requests.findOutcome(hashSecret(value.token), now())
    if (kept === null) return seeOther(formPath)
    return seeOther(
      paths.sent,
      await cookie.write({
        ...(kept.applicationCode === null ? {} : { applicationCode: kept.applicationCode }),
        email: kept.email,
        outcome: kept.outcome,
        ...(kept.outcome === 'waiting' ? { since: calendarDate(kept.since) } : {}),
        source: kept.source,
        ...(kept.donationYear === null ? {} : { year: kept.donationYear }),
      }),
    )
  }

  /** On to the step after the code, for a browser that is past it; `null` for one that is not. */
  async function pastCode(current: NonNullable<Awaited<ReturnType<typeof pending>>>) {
    let { prover } = form
    if (prover === undefined || !(await prover.isProven(current.request))) return null
    let { token } = current.cookie
    return seeOther(prover.path, await cookie.write({ isProven: true, token }))
  }

  /** What the right code ended in for a request that it does not send. */
  async function afterProof(
    request: Request,
    prover: AddressProver,
    current: NonNullable<Awaited<ReturnType<typeof pending>>>,
    codeId: string,
    at: Temporal.Instant,
  ): Promise<Response> {
    let { token } = current.cookie
    let proof = await prover.prove(current.request, codeId, at, { tokenHash: hashSecret(token) })
    switch (proof.outcome) {
      case 'gone':
        return noLongerPending(request)
      case 'stale':
        return seeOther(paths.code)
      case 'proven':
        return seeOther(prover.path, await cookie.write({ isProven: true, token }))
      case 'waiting':
        return seeOther(
          paths.sent,
          await cookie.write({
            email: current.request.contactEmail,
            outcome: 'waiting',
            since: calendarDate(proof.since),
            source: null,
          }),
        )
    }
  }

  /** A place under the hourly limit of forms from the request's IP address. */
  function reserveSend(request: Request, at: Temporal.Instant): Promise<boolean> {
    return limits.reserve('form', clientAddress(request, environment), formLimit, at)
  }

  /** Sends a code that is already committed, and marks it sent when the mail service took it. */
  async function sendCode(code: string, codeId: string, to: string) {
    let result = await mailer(codeEmail({ code, codeId, to, words: form.emailWords }))
    if (result.ok) await requests.markSent(codeId, now())
    else await requests.markSendFailed(codeId, now())
    return result.ok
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
    /** The unverified request of this browser, for _Opravit údaje_, or `null`. */
    async pendingRequest(context: AppContext): Promise<UnverifiedRequest | null> {
      return (await pending(context.request))?.request ?? null
    },

    pending,
    noLongerPending,
    reserveSend,

    /** The signed instant a form is drawn at. */
    drawnAt(): string {
      return signFormStamp(form.stampPurpose, formSecrets, now())
    },

    /**
     * The answer to what a bot sends, or `null` for a person's form. It goes before anything
     * else, the field checks and the form key included: a bot's form is neither counted nor
     * stored. It is answered as a sent form is, a cookie of the same shape included; the token
     * matches no request, so the code step leads back to the form as for a request that is gone.
     */
    async refuseBot(context: AppContext): Promise<Response | null> {
      if (isPersonsSend(sentForm(context), form.stampPurpose, formSecrets, now())) return null
      return seeOther(paths.code, await cookie.write({ token: newFormToken() }))
    },

    /**
     * The one-time key a form came with, which every answer to it keeps (`10g`); a new one for a
     * form without a usable key.
     */
    formKeyOf(context: AppContext): string {
      let sent = sentForm(context).get('formKey')
      return typeof sent === 'string' && FORM_KEY.test(sent) ? sent : newFormToken()
    },

    /**
     * The same form sent again, after an answer lost on the way (`10g`): its first send's request,
     * whose code already went, under no second place in the limits. Edited fields change nothing;
     * the code step shows where the code went. `null` when the key created no request.
     */
    async resume(formKey: string): Promise<Response | null> {
      let token = newFormToken()
      let resumed = await requests.resumeByFormKey(hashSecret(formKey), hashSecret(token), kind.id)
      return resumed === null ? null : seeOther(paths.code, await cookie.write({ token }))
    },

    /** Stores the request and sends its code, unless a limit refuses it. */
    async start(
      context: AppContext,
      formKey: string,
      request: FormRequest,
    ): Promise<FormRefusal | Response> {
      let at = now()
      if (!(await reserveSend(context.request, at))) return { kind: 'network' }
      let refusal = await reserveCode(request.contactEmail, at)
      if (refusal !== null) return refusal

      let previous = await cookie.read(context.request)
      let token = newFormToken()
      let code = newCode()
      let created = await requests.createUnverified(
        {
          ...request,
          codeHash: hashSecret(code),
          formKeyHash: hashSecret(formKey),
          kind: kind.id,
          replacesTokenHash:
            previous !== null && 'token' in previous ? hashSecret(previous.token) : null,
          tokenHash: hashSecret(token),
        },
        at,
      )
      if (created === null) {
        let resumed = await requests.resumeByFormKey(
          hashSecret(formKey),
          hashSecret(token),
          kind.id,
        )
        if (resumed === null) return seeOther(paths.index)
        return seeOther(paths.code, await cookie.write({ token }))
      }

      // After the commit: an e-mail never announces a code the database does not hold.
      await sendCode(code, created.codeId, request.contactEmail)
      return seeOther(paths.code, await cookie.write({ token }))
    },

    /* `10b`. Without a request of its own the browser has nothing to enter a code for. */
    async code(context: AppContext) {
      let current = await pending(context.request)
      if (current === null) return noLongerPending(context.request)
      let onward = await pastCode(current)
      if (onward !== null) return onward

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

      return privatePage(
        context,
        <CodePage
          email={current.request.contactEmail}
          notice={notice}
          paths={paths}
          resendRefusal={null}
          state={{ kind: state }}
          submitWords={submitWords}
        />,
        200,
        setCookie,
      )
    },

    async verify(context: AppContext) {
      let current = await pending(context.request)
      if (current === null) return noLongerPending(context.request)
      let onward = await pastCode(current)
      if (onward !== null) return onward

      // Like a field of the form over its limit: refused before anything is stored.
      let sent = sentForm(context).get('code')
      let typed = typeof sent === 'string' ? sent : ''
      if (normalizeCodeInput(typed).length > CODE_LENGTH) return badRequest()

      let at = now()
      let { code, isUnsent } = await codeStateOf(current.request, at)
      let email = current.request.contactEmail
      function refused(state: CodeState) {
        return privatePage(
          context,
          <CodePage
            email={email}
            notice={isUnsent ? 'unsent' : null}
            paths={paths}
            resendRefusal={null}
            state={state}
            submitWords={submitWords}
          />,
          422,
        )
      }

      // The attempt is taken before the comparison, so codes sent at once share none.
      let attempt = code === null ? null : await requests.takeAttempt(code.id, at)
      // A newer code was asked for in the meantime: the step shows it ready, as after a resend.
      if (
        code !== null &&
        attempt === null &&
        (await requests.currentCode(current.request.id))?.id !== code.id
      ) {
        return seeOther(paths.code)
      }
      if (code === null || attempt === null) return refused({ kind: 'spent' })
      if (!codeMatches(typed, code.codeHash)) {
        let remaining = CODE_ATTEMPTS - attempt
        return refused(remaining > 0 ? { kind: 'wrong', remaining } : { kind: 'spent' })
      }

      if (form.prover !== undefined) {
        return afterProof(context.request, form.prover, current, code.id, at)
      }

      // Read before the request goes: one that repeats a waiting request is deleted.
      let year = (await form.yearOf?.(current.request)) ?? null
      let { source } = current.request
      let verification = await requests.verify(
        current.request,
        code.id,
        form.proposedAddress?.(current.request) ?? null,
        at,
        {
          applicationCode: null,
          donationYear: year,
          source,
          tokenHash: hashSecret(current.cookie.token),
        },
      )
      if (verification.outcome === 'gone') return seeOther(paths.index)
      if (verification.outcome === 'stale') return seeOther(paths.code)
      // After the commit, and only for the submit that verified it: one notice per request.
      if (verification.outcome === 'sent' && verification.isNew) {
        await form.notify(current.request, verification.verifiedAt)
      }
      let outcome: RequestCookieValue = {
        email,
        outcome: verification.outcome,
        ...(verification.outcome === 'waiting' ? { since: calendarDate(verification.since) } : {}),
        source,
        ...(year === null ? {} : { year }),
      }
      return seeOther(paths.sent, await cookie.write(outcome))
    },

    /* _Poslat nový kód_: under the same limits as the form, and only the newest code counts. */
    async resend(context: AppContext) {
      let current = await pending(context.request)
      if (current === null) return noLongerPending(context.request)
      let onward = await pastCode(current)
      if (onward !== null) return onward

      let at = now()
      let email = current.request.contactEmail
      let refusal = await reserveCode(email, at)
      if (refusal !== null) {
        let { isUnsent, state } = await codeStateOf(current.request, at)
        return privatePage(
          context,
          <CodePage
            email={email}
            notice={isUnsent ? 'unsent' : null}
            paths={paths}
            resendRefusal={refusal}
            state={{ kind: state }}
            submitWords={submitWords}
          />,
          429,
        )
      }

      let code = newCode()
      let codeId = await requests.addCode(current.request.id, hashSecret(code), at)
      let isSent = await sendCode(code, codeId, email)
      let { token } = current.cookie
      return seeOther(
        paths.code,
        await cookie.write(isSent ? { notice: 'resent', token } : { token }),
      )
    },

    /** What the right code ended in, from the cookie it wrote, or `null` without it. */
    async outcome(context: AppContext) {
      let value = await cookie.read(context.request)
      return value !== null && 'outcome' in value ? value : null
    },
  }
}
