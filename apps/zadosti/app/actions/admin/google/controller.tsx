import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createGoogleSignInController } from '@vednemesicnik/server-kit/sign-in/google-controller.server.ts'

import {
  ADMINISTRATOR_SESSION_KEY,
  type ChooseAccountCookie,
  REFUSED_EMAIL_SESSION_KEY,
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  type StoredAdministrator,
} from '../../../auth/session.server.ts'
import { decideSignIn, type SignInRefusal } from '../../../auth/sign-in.ts'
import type { AdministratorStore } from '../../../data/administrators.server.ts'
import type { GoogleCredentials } from '../../../environment.server.ts'
import { routes } from '../../../routes.ts'

export type GoogleSignIn = {
  administrators: AdministratorStore
  chooseAccount: ChooseAccountCookie
  /** Žádosti's own OAuth client, or `null` outside production when none is configured. */
  credentials: GoogleCredentials | null
  /** Without the `@`. */
  domain: string
  /** The suite's and the fake app's Google; never set where the app runs for real. */
  fake?: FakeGoogle
  origin: string
  signedInUntil: SignedInUntilCookie
}

/**
 * Google's sign-in on the kit's controller, against Žádosti's policy (`20a`): an account on the
 * domain named in the administrators' list. An address refused as `not-admin` is kept in the
 * session for the sign-in page's sentence until the next sign-in that succeeds.
 */
export default function createGoogleController({
  administrators,
  chooseAccount,
  credentials,
  domain,
  fake,
  origin,
  signedInUntil,
}: GoogleSignIn) {
  return createGoogleSignInController(routes.admin.google, {
    chooseAccount,
    credentials,
    decide: (_context, profile) =>
      decideSignIn(profile, domain, async (email) => (await administrators.find(email)) !== null),
    domain,
    fake,
    home: routes.admin.requests.index.href(),
    lifetime: SESSION_LIFETIME,
    open(session, { displayName, email }) {
      session.unset(REFUSED_EMAIL_SESSION_KEY)
      session.set(ADMINISTRATOR_SESSION_KEY, { displayName, email } satisfies StoredAdministrator)
    },
    origin,
    async record(_context, { admission, profile }) {
      await administrators.recordSignIn(admission.email, profile.name)
    },
    refuse(context, { email, reason }, redirectTo) {
      let error: SignInRefusal = reason
      if (error === 'not-admin' && email !== undefined) {
        context.get(Session).set(REFUSED_EMAIL_SESSION_KEY, email)
      }
      let params = new URLSearchParams({ error })
      if (redirectTo !== undefined) params.set('redirectTo', redirectTo)
      return redirect(`${routes.admin.signIn.href()}?${params}`, 303)
    },
    signedInUntil,
    signInPath: routes.admin.signIn.href(),
  })
}
