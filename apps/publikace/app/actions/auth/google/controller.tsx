import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'
import { createGoogleSignInController } from '@vednemesicnik/server-kit/sign-in/google-controller.server.ts'
import type { PeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'

import { decideAccess } from '../../../auth/access.server.ts'
import type { GoogleCredentials } from '../../../auth/environment.server.ts'
import {
  type ChooseAccountCookie,
  EDITOR_SESSION_KEY,
  REFUSED_EMAIL_SESSION_KEY,
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  storedPerson,
} from '../../../auth/session.server.ts'
import { now } from '../../../domain/time.ts'
import { Access } from '../../../middleware/access.server.ts'
import { routes } from '../../../routes.ts'
import type { SignInError } from '../sign-in-page.tsx'

/**
 * The OAuth client, the origin Google sends the browser back to, the marker that makes the next
 * sign-in a chosen one, and where whoever signed in is written.
 */
export type GoogleSignIn = {
  chooseAccount: ChooseAccountCookie
  credentials: GoogleCredentials | null
  origin: string
  people: PeopleStore
}

/**
 * Google's sign-in on the kit's controller, against Publikace's access (`03`): the domain, the
 * Přístup list and the groups, read for each request. An address refused as `notlisted` is kept
 * in the session for the sign-in page's sentence until the next sign-in that succeeds.
 */
export default function createGoogleController(
  signedInUntil: SignedInUntilCookie,
  { chooseAccount, credentials, origin, people }: GoogleSignIn,
) {
  return createGoogleSignInController(routes.auth.google, {
    chooseAccount,
    credentials,
    async decide(context, profile) {
      let askedAt = Date.now()
      let decision = await decideAccess(profile, context.get(Access))
      return decision.allowed ? { ...decision, askedAt } : decision
    },
    domain: (context) => context.get(Access).domain,
    home: routes.home.href(),
    lifetime: SESSION_LIFETIME,
    open(session, admission) {
      session.unset(REFUSED_EMAIL_SESSION_KEY)
      session.set(EDITOR_SESSION_KEY, storedPerson(admission, admission.askedAt))
    },
    origin,
    async record(_context, { admission }) {
      /* A decision without a name says the address, which `people` keeps apart from a name. */
      let name = admission.displayName === admission.email ? '' : admission.displayName
      await people.recordSignIn(admission.email, name, now())
    },
    refuse(context, { email, reason }, redirectTo) {
      let error: SignInError = reason
      if (error === 'notlisted' && email !== undefined) {
        context.get(Session).set(REFUSED_EMAIL_SESSION_KEY, email)
      }
      let params = new URLSearchParams({ error })
      if (redirectTo !== undefined) params.set('redirectTo', redirectTo)
      return redirect(`${routes.auth.signIn.href()}?${params}`, 303)
    },
    signedInUntil,
    signInPath: routes.auth.signIn.href(),
  })
}
