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

import { type Groups, startAsking } from '../../auth/membership.server.ts'
import {
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  type StoredPerson,
  PERSON_SESSION_KEY,
} from '../../auth/session.server.ts'
import { decideSignIn, type SignInRefusal } from '../../auth/sign-in.ts'
import type { PeopleStore } from '../../data/people.server.ts'
import { now, stamp } from '../../domain/time.ts'
import type { GoogleCredentials } from '../../environment.server.ts'
import type { AppContext } from '../../router.ts'
import { routes } from '../../routes.ts'

export type GoogleSignIn = {
  /** Portál's own OAuth client, or `null` outside production when none is configured. */
  credentials: GoogleCredentials | null
  /** Without the `@`. */
  domain: string
  /** The suite's and the fake app's Google; never set where the app runs for real. */
  fake?: FakeGoogle
  groups: Groups
  origin: string
  people: PeopleStore
  signedInUntil: SignedInUntilCookie
}

function refuse(error: SignInRefusal, redirectTo: string | undefined): Response {
  let params = new URLSearchParams({ error })
  if (redirectTo !== undefined) params.set('redirectTo', redirectTo)
  return redirect(`${routes.signIn.href()}?${params}`, 303)
}

/**
 * What happens once Google has vouched for somebody (`10a`), whether it was Google or the fake
 * Google that answered: the person's row, a new session, and the groups asked now without waiting,
 * so the first page finds the answers kept.
 */
async function completeGoogleSignIn(
  context: AppContext,
  { domain, groups, people, signedInUntil }: GoogleSignIn,
  claims: Record<string, unknown>,
  redirectTo: string | undefined,
): Promise<Response> {
  let decision = decideSignIn(googleProfile(claims), domain)
  if (!decision.allowed) return refuse(decision.reason, redirectTo)

  let at = now()
  await people.recordSignIn(decision.email, decision.displayName, at)

  // Rotates the session id, so a session somebody fixed before the sign-in is worthless.
  let session = completeAuth(context)
  session.set(PERSON_SESSION_KEY, {
    displayName: decision.displayName,
    email: decision.email,
  } satisfies StoredPerson)
  startAsking(groups, decision.email)

  let response = redirect(redirectTo ?? routes.home.href(), 303)
  response.headers.append(
    'Set-Cookie',
    await signedInUntil.serialize(stamp(at.add(SESSION_LIFETIME))),
  )
  return response
}

/**
 * Google's code flow with `state` and PKCE, on the kit's provider and Portál's own client; with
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
