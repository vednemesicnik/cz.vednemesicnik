import { completeAuth, finishExternalAuth, startExternalAuth } from 'remix/auth'
import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import {
  createGoogleProvider,
  failedFinishLine,
  googleProfile,
} from '@vednemesicnik/server-kit/sign-in/google.server.ts'
import { localPath } from '@vednemesicnik/server-kit/sign-in/local-path.ts'

import { decideAccess } from '../../../auth/access.server.ts'
import type { GoogleCredentials } from '../../../auth/environment.server.ts'
import {
  EDITOR_SESSION_KEY,
  REFUSED_EMAIL_SESSION_KEY,
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  storedPerson,
} from '../../../auth/session.server.ts'
import { now, stamp } from '../../../domain/time.ts'
import { Access } from '../../../middleware/access.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import type { SignInError } from '../sign-in-page.tsx'

/** The OAuth client and the origin Google sends the browser back to. */
export type GoogleSignIn = { credentials: GoogleCredentials | null; origin: string }

function refuse(error: SignInError, redirectTo: string | undefined): Response {
  let params = new URLSearchParams({ error })
  if (redirectTo !== undefined) params.set('redirectTo', redirectTo)
  return redirect(`${routes.auth.signIn.href()}?${params}`, 303)
}

/** What happens once Google has vouched for somebody; exported so it is tested without Google. */
export async function completeGoogleSignIn(
  context: AppContext,
  signedInUntil: SignedInUntilCookie,
  claims: Record<string, unknown>,
  redirectTo: string | undefined,
): Promise<Response> {
  let access = context.get(Access)
  let decision = await decideAccess(googleProfile(claims), access)

  if (!decision.allowed) {
    if (decision.reason === 'notlisted') {
      context.get(Session).set(REFUSED_EMAIL_SESSION_KEY, decision.email)
    }
    return refuse(decision.reason, redirectTo)
  }

  let at = now()
  await access.directory.recordSignIn(decision.email, decision.displayName, at)

  // Rotates the session id, so a session somebody fixed before the sign-in is worthless.
  let session = completeAuth(context)
  session.unset(REFUSED_EMAIL_SESSION_KEY)
  session.set(EDITOR_SESSION_KEY, storedPerson(decision))

  let response = redirect(redirectTo ?? routes.home.href(), 303)
  response.headers.append(
    'Set-Cookie',
    await signedInUntil.serialize(stamp(at.add(SESSION_LIFETIME))),
  )
  return response
}

export default function createGoogleController(
  signedInUntil: SignedInUntilCookie,
  signIn: GoogleSignIn,
) {
  let provider = createGoogleProvider({
    callbackPath: routes.auth.google.callback.href(),
    credentials: signIn.credentials,
    origin: signIn.origin,
  })

  return createController(routes.auth.google, {
    actions: {
      async start(context) {
        let redirectTo = localPath(context.url.searchParams.get('redirectTo'))
        let google = provider(context.get(Access).domain)
        if (google === null) return refuse('oauth', redirectTo)

        return await startExternalAuth(google, context, { returnTo: redirectTo ?? null })
      },

      async callback(context) {
        let google = provider(context.get(Access).domain)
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
          signedInUntil,
          finished.result.profile as Record<string, unknown>,
          // `finishExternalAuth` checks it too; the redirect is guarded where it happens.
          localPath(finished.returnTo ?? null),
        )
      },
    },
  })
}
