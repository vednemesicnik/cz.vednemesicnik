import { completeAuth, finishExternalAuth, startExternalAuth } from 'remix/auth'
import { redirect } from 'remix/response/redirect'
import { createController, type RequestContext, type RouterTypes } from 'remix/router'
import type { Route } from 'remix/routes'
import { Session } from 'remix/session'

import { stamp } from '../stamp.ts'
import {
  type ChooseAccountCookie,
  chooseAccountFor,
  choosesAccount,
  forgetChooseAccount,
  type SignedInUntilCookie,
} from './cookies.ts'
import type { SignInAdmission } from './domain-decision.ts'
import type { GoogleCredentials } from './environment.ts'
import type { FakeGoogle } from './fake-google.server.ts'
import {
  createGoogleProvider,
  failedFinishLine,
  googleProfile,
  type GoogleProfile,
} from './google.server.ts'
import { localPath } from './local-path.ts'
import {
  isQuietGoogleError,
  quietSignInPath,
  SILENT_ATTEMPT_PAUSE,
  SILENT_PARAM,
} from './silent-sign-in.ts'

/** The session key under which a silent attempt keeps where it was headed until Google answers. */
const SILENT_ATTEMPT_KEY = '__auth_silent'

type SilentAttempt = { returnTo: string | null }

/**
 * The context the router hands an app's actions: the app's own where it declares one in
 * `RouterTypes`, so that a hook reads the entries its middleware set.
 */
export type AppRequestContext = RouterTypes extends {
  context: infer Context extends RequestContext<any, any>
}
  ? Context
  : RequestContext

/** The way to Google and the way back, as an app's route map names them. */
export type GoogleSignInRoutes = { callback: Route; start: Route }

/** Why a sign-in did not let somebody in: the app's reason, or `oauth` for a return that failed. */
export type SignInRefusal<Reason extends string> = { email?: string; reason: Reason | 'oauth' }

/** What the app's policy answered about whom Google vouched for. */
export type SignInDecision<Admission extends SignInAdmission, Reason extends string> =
  | Admission
  | { allowed: false; email?: string; reason: Reason }

/** Whom a sign-in let in, when, and what Google said of them. */
export type SignedIn<Admission extends SignInAdmission> = {
  admission: Admission
  at: Temporal.Instant
  profile: GoogleProfile
}

/** What the controller needs of an app: its client and its policy, at the four points it asks. */
export type GoogleSignInOptions<Admission extends SignInAdmission, Reason extends string> = {
  /**
   * The marker that makes the next sign-in a chosen one: set here for a silent attempt, so it is
   * made once a visit, and forgotten at every sign-in.
   */
  chooseAccount: ChooseAccountCookie
  /** The app's own OAuth client, or `null` outside production when none is configured. */
  credentials: GoogleCredentials | null
  /** Who may sign in: the app's policy, asked once Google has vouched for somebody. */
  decide(
    context: AppRequestContext,
    profile: GoogleProfile,
    domain: string,
  ): Promise<SignInDecision<Admission, Reason>> | SignInDecision<Admission, Reason>
  /** The Workspace domain without the `@`, or how a request reads it. */
  domain: string | ((context: AppRequestContext) => string)
  /** The suite's and the fake app's Google; never set where the app runs for real. */
  fake?: FakeGoogle
  /** Where a sign-in goes without a `redirectTo`. */
  home: string
  /** How long a sign-in lasts, which the signed-in-until marker says. */
  lifetime: Temporal.Duration
  now?: () => Temporal.Instant
  /**
   * What the new session holds: the identity under the app's key and whatever else it keeps.
   * Called once `completeAuth()` has rotated the id.
   */
  open(session: Session, admission: Admission): Promise<void> | void
  origin: string
  /** The app's record of the sign-in, written before the session changes. */
  record?(context: AppRequestContext, signedIn: SignedIn<Admission>): Promise<void>
  /** The answer to a refused sign-in: the app's sign-in page, or wherever its policy sends it. */
  refuse(
    context: AppRequestContext,
    refusal: SignInRefusal<Reason>,
    redirectTo: string | undefined,
  ): Response
  signedInUntil: SignedInUntilCookie
  /** The app's sign-in page, where a silent attempt that let nobody in ends without a message. */
  signInPath: string
}

/** The session the flow keeps its state in, which the app's session middleware provides. */
function sessionOf(context: AppRequestContext): Session {
  let session = context.get(Session)
  if (session === undefined)
    throw new Error('The Google sign-in runs behind the session middleware')
  return session
}

/** The silent attempt this return from Google answers, if it answers one, taken once. */
function takeSilentAttempt(context: AppRequestContext): SilentAttempt | null {
  let session = sessionOf(context)
  if (!session.has(SILENT_ATTEMPT_KEY)) return null
  let attempt = session.get(SILENT_ATTEMPT_KEY) as SilentAttempt
  session.unset(SILENT_ATTEMPT_KEY)
  return attempt
}

/** Forgets an attempt a chosen start replaces, without touching a session that holds none. */
function forgetSilentAttempt(context: AppRequestContext) {
  let session = sessionOf(context)
  if (session.has(SILENT_ATTEMPT_KEY)) session.unset(SILENT_ATTEMPT_KEY)
}

/**
 * Google's code flow with `state` and PKCE, on the kit's provider and the app's own client; with
 * a fake Google, the way there leads straight back to the callback with its answer, and the rest
 * runs as it does with Google.
 *
 * Once Google has vouched for somebody, the app decides; a refusal is the app's answer, an
 * admission is recorded, the session id rotated, so a session somebody fixed before the sign-in
 * is worthless, the session filled, and the browser sent on with the marker of when the sign-in
 * ends.
 *
 * `start` with `?silent=1` asks Google with `prompt=none`, once a visit: a browser that carries
 * the `chooseAccount` marker goes to the sign-in page instead, and the attempt sets the marker
 * for `SILENT_ATTEMPT_PAUSE`. An attempt that lets nobody in, whatever Google or the app's policy
 * answered, ends on the sign-in page without a message and without the app's `refuse`.
 */
export function createGoogleSignInController<
  Routes extends GoogleSignInRoutes,
  Admission extends SignInAdmission,
  Reason extends string,
>(routes: Routes, options: GoogleSignInOptions<Admission, Reason>) {
  let now = options.now ?? (() => Temporal.Now.instant())
  let domainOf = (context: AppRequestContext) =>
    typeof options.domain === 'string' ? options.domain : options.domain(context)
  let isSilent = (context: AppRequestContext) => context.url.searchParams.get(SILENT_PARAM) === '1'
  let quiet = (redirectTo: string | undefined) =>
    redirect(quietSignInPath(options.signInPath, redirectTo), 303)

  /**
   * A silent attempt, made by `go` unless this browser must choose its account; either way the
   * attempt is not made again for a while.
   */
  async function startSilently(
    context: AppRequestContext,
    redirectTo: string | undefined,
    go: () => Promise<Response> | Response,
  ): Promise<Response> {
    if (await choosesAccount(options.chooseAccount, context.request)) return quiet(redirectTo)

    sessionOf(context).set(SILENT_ATTEMPT_KEY, {
      returnTo: redirectTo ?? null,
    } satisfies SilentAttempt)
    let response = await go()
    response.headers.append(
      'Set-Cookie',
      await chooseAccountFor(options.chooseAccount, SILENT_ATTEMPT_PAUSE),
    )
    return response
  }

  /**
   * A silent attempt that did not finish: the sign-in page without a message, and a line in the
   * log unless Google only said the person has to choose.
   */
  function silentFailed(error: unknown, code: string | null, redirectTo: string | undefined) {
    if (!isQuietGoogleError(code)) {
      console.error(`[auth] A silent Google sign-in did not finish: ${failedFinishLine(error)}`)
    }
    return quiet(redirectTo)
  }

  async function signIn(
    context: AppRequestContext,
    claims: Record<string, unknown>,
    redirectTo: string | undefined,
    isSilentAttempt: boolean,
  ): Promise<Response> {
    let profile = googleProfile(claims)
    let decision = await options.decide(context, profile, domainOf(context))
    if (!decision.allowed) {
      if (isSilentAttempt) return quiet(redirectTo)
      return options.refuse(context, { email: decision.email, reason: decision.reason }, redirectTo)
    }

    let at = now()
    await options.record?.(context, { admission: decision, at, profile })

    let session = completeAuth(context)
    await options.open(session, decision)

    let response = redirect(redirectTo ?? options.home, 303)
    response.headers.append(
      'Set-Cookie',
      await options.signedInUntil.serialize(stamp(at.add(options.lifetime))),
    )
    response.headers.append('Set-Cookie', await forgetChooseAccount(options.chooseAccount))
    return response
  }

  function failed(context: AppRequestContext, error: unknown): Response {
    console.error(`[auth] Google sign-in did not finish: ${failedFinishLine(error)}`)
    return options.refuse(context, { reason: 'oauth' }, undefined)
  }

  if (options.fake !== undefined) {
    let fake = options.fake
    return createController(routes as GoogleSignInRoutes, {
      actions: {
        start(context) {
          let redirectTo = localPath(context.url.searchParams.get('redirectTo'))
          if (isSilent(context)) {
            return startSilently(context, redirectTo, () => redirect(routes.callback.href(), 303))
          }

          forgetSilentAttempt(context)
          let params = new URLSearchParams(redirectTo === undefined ? {} : { redirectTo })
          let query = params.size === 0 ? '' : `?${params}`
          return redirect(`${routes.callback.href()}${query}`, 303)
        },

        callback(context) {
          let attempt = takeSilentAttempt(context)
          if (attempt !== null) {
            let redirectTo = localPath(attempt.returnTo)
            let answer = fake.silentAnswer()
            if (typeof answer === 'string') return silentFailed(null, answer, redirectTo)
            if (answer instanceof Error) return silentFailed(answer, null, redirectTo)
            return signIn(context, answer, redirectTo, true)
          }

          let answer = fake.answer()
          if (answer instanceof Error) return failed(context, answer)
          let redirectTo = localPath(context.url.searchParams.get('redirectTo'))
          return signIn(context, answer, redirectTo, false)
        },
      },
    })
  }

  let provider = createGoogleProvider({
    callbackPath: routes.callback.href(),
    credentials: options.credentials,
    origin: options.origin,
  })

  return createController(routes as GoogleSignInRoutes, {
    actions: {
      async start(context) {
        let redirectTo = localPath(context.url.searchParams.get('redirectTo'))
        let returnTo = redirectTo ?? null
        if (isSilent(context)) {
          return startSilently(context, redirectTo, () => {
            let google = provider(domainOf(context), 'none')
            return google === null
              ? quiet(redirectTo)
              : startExternalAuth(google, context, { returnTo })
          })
        }

        forgetSilentAttempt(context)
        let google = provider(domainOf(context))
        if (google === null) return options.refuse(context, { reason: 'oauth' }, redirectTo)

        return await startExternalAuth(google, context, { returnTo })
      },

      async callback(context) {
        let attempt = takeSilentAttempt(context)
        /* Either prompt's provider finishes the flow: they share the client and the way back. */
        let google = provider(domainOf(context))
        if (google === null) {
          if (attempt !== null) return quiet(localPath(attempt.returnTo))
          return options.refuse(context, { reason: 'oauth' }, undefined)
        }

        let finished
        try {
          finished = await finishExternalAuth(google, context)
        } catch (error) {
          if (attempt === null) return failed(context, error)
          let code = context.url.searchParams.get('error')
          return silentFailed(error, code, localPath(attempt.returnTo))
        }

        return signIn(
          context,
          finished.result.profile as Record<string, unknown>,
          // `finishExternalAuth` checks it too; the redirect is guarded where it happens.
          localPath(finished.returnTo ?? null),
          attempt !== null,
        )
      },
    },
  })
}
