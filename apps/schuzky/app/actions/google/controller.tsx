import { completeAuth, finishExternalAuth, startExternalAuth } from 'remix/auth'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import {
  createGoogleProvider,
  failedFinishLine,
  googleProfile,
} from '@vednemesicnik/server-kit/sign-in/google.server.ts'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'

import { askOrganiser, type Organising } from '../../auth/organiser.server.ts'
import {
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  type StoredUser,
  USER_SESSION_KEY,
} from '../../auth/session.server.ts'
import { decideSignIn, type SignInRefusal } from '../../auth/sign-in.ts'
import type { UserStore } from '../../data/users.server.ts'
import { now, stamp } from '../../domain/time.ts'
import type { GoogleCredentials } from '../../environment.server.ts'
import type { AppContext } from '../../router.ts'
import { SHARED_FORM_PATH } from '../../meetings/links.ts'
import { routes } from '../../routes.ts'

export type GoogleSignIn = {
  /** Schůzky's own OAuth client, or `null` outside production when none is configured. */
  credentials: GoogleCredentials | null
  /** Without the `@`. */
  domain: string
  /** The suite's and the fake app's Google; never set where the app runs for real. */
  fake?: FakeGoogle
  organising: Organising
  origin: string
  signedInUntil: SignedInUntilCookie
  users: UserStore
}

function refuse(error: SignInRefusal, redirectTo: string | undefined): Response {
  /* An account off the domain, from the open link's form, goes back to the form, which says why
     (`17g`): the visitor still has the form's way to vote. */
  if (error === 'domain' && redirectTo !== undefined && SHARED_FORM_PATH.test(redirectTo)) {
    return redirect(`${redirectTo}?${new URLSearchParams({ error })}`, 303)
  }
  let params = new URLSearchParams({ error })
  if (redirectTo !== undefined) params.set('redirectTo', redirectTo)
  return redirect(`${routes.signIn.href()}?${params}`, 303)
}

/**
 * What happens once Google has vouched for somebody (`10a`), whether it was Google or the fake
 * Google that answered: the user's row, a new session, and whether they may create meetings,
 * asked now so the first page that needs it already knows.
 */
async function completeGoogleSignIn(
  context: AppContext,
  { domain, organising, signedInUntil, users }: GoogleSignIn,
  claims: Record<string, unknown>,
  redirectTo: string | undefined,
): Promise<Response> {
  let decision = decideSignIn(googleProfile(claims), domain)
  if (!decision.allowed) return refuse(decision.reason, redirectTo)

  let at = now()
  await users.recordSignIn(decision.email, decision.displayName, at)
  let user = await users.find(decision.email)

  // Rotates the session id, so a session somebody fixed before the sign-in is worthless.
  let session = completeAuth(context)
  session.set(USER_SESSION_KEY, {
    displayName: decision.displayName,
    email: decision.email,
  } satisfies StoredUser)
  await askOrganiser(organising, session, decision.email)

  /* Until the overview exists, an administrator has nothing to do on `/` but go on to Settings,
     even when `/` is where the sign-in started. */
  let landing = user?.isAdmin === true ? routes.settings.index.href() : routes.home.href()
  let target = redirectTo === undefined || redirectTo === routes.home.href() ? landing : redirectTo
  let response = redirect(target, 303)
  response.headers.append(
    'Set-Cookie',
    await signedInUntil.serialize(stamp(at.add(SESSION_LIFETIME))),
  )
  return response
}

/**
 * Google's code flow with `state` and PKCE, on the kit's provider and Schůzky's own client; with
 * a fake Google, the way there leads straight back to the callback with its answer.
 */
export default function createGoogleController(signIn: GoogleSignIn) {
  if (signIn.fake !== undefined) return createFakeGoogleController(signIn, signIn.fake)

  let provider = createGoogleProvider({
    callbackPath: routes.google.callback.href(),
    credentials: signIn.credentials,
    origin: signIn.origin,
  })

  return createController(routes.google, {
    actions: {
      async start(context) {
        let redirectTo = localPath(context.url.searchParams.get('redirectTo'))
        let google = provider(signIn.domain)
        if (google === null) return refuse('oauth', redirectTo)

        return await startExternalAuth(google, context, { returnTo: redirectTo ?? null })
      },

      async callback(context) {
        let google = provider(signIn.domain)
        if (google === null) return refuse('oauth', undefined)

        let finished
        try {
          finished = await finishExternalAuth(google, context)
        } catch (error) {
          console.error(`[auth] Google sign-in did not finish: ${failedFinishLine(error)}`)
          return refuse('oauth', undefined)
        }

        return completeGoogleSignIn(
          context,
          signIn,
          finished.result.profile as Record<string, unknown>,
          // `finishExternalAuth` checks it too; the redirect is guarded where it happens.
          localPath(finished.returnTo ?? null),
        )
      },
    },
  })
}

function createFakeGoogleController(signIn: GoogleSignIn, fake: FakeGoogle) {
  return createController(routes.google, {
    actions: {
      start(context) {
        let redirectTo = localPath(context.url.searchParams.get('redirectTo'))
        let params = new URLSearchParams(redirectTo === undefined ? {} : { redirectTo })
        let query = params.size === 0 ? '' : `?${params}`
        return redirect(`${routes.google.callback.href()}${query}`, 303)
      },

      callback(context) {
        let answer = fake.answer()
        let redirectTo = localPath(context.url.searchParams.get('redirectTo'))
        if (answer instanceof Error) {
          console.error(`[auth] Google sign-in did not finish: ${failedFinishLine(answer)}`)
          return refuse('oauth', undefined)
        }
        return completeGoogleSignIn(context, signIn, answer, redirectTo)
      },
    },
  })
}
