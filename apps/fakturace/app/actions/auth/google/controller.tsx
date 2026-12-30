import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { createGoogleSignInController } from '@vednemesicnik/server-kit/sign-in/google-controller.server.ts'

import type { AccessRule } from '../../../auth/access.server.ts'
import {
  type ChooseAccountCookie,
  EDITOR_SESSION_KEY,
  REFUSED_EMAIL_SESSION_KEY,
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  type StoredEditor,
} from '../../../auth/session.server.ts'
import { decideSignIn, type SignInError } from '../../../auth/sign-in.ts'
import type { PeopleStore } from '../../../data/people.server.ts'
import type { GoogleCredentials } from '../../../environment.server.ts'
import { routes } from '../../../routes.ts'

export type GoogleSignIn = {
  access: AccessRule
  administrators: Pick<AdministratorStore, 'isAdministrator'>
  chooseAccount: ChooseAccountCookie
  /** Fakturace's own OAuth client, or `null` outside production when none is configured. */
  credentials: GoogleCredentials | null
  /** Without the `@`. */
  domain: string
  /** The suite's and the fake app's Google; never set where the app runs for real. */
  fake?: FakeGoogle
  origin: string
  people: Pick<PeopleStore, 'recordSignIn'>
  signedInUntil: SignedInUntilCookie
}

/**
 * Google's sign-in on the kit's controller, against Fakturace's policy: an account on the domain
 * that is in a listed group, or an administrator. The groups are asked anew here even while an
 * answer is kept, so somebody just added to one gets in at once. The person's row is written only
 * once they are let in.
 */
export default function createGoogleController({
  access,
  administrators,
  chooseAccount,
  credentials,
  domain,
  fake,
  origin,
  people,
  signedInUntil,
}: GoogleSignIn) {
  return createGoogleSignInController(routes.auth.google, {
    chooseAccount,
    credentials,
    decide: (_context, profile) =>
      decideSignIn(profile, domain, {
        decideAccess: (email) => access.decide(email, { renew: true }),
        isAdministrator: (email) => administrators.isAdministrator(email),
      }),
    domain,
    fake,
    home: routes.home.href(),
    lifetime: SESSION_LIFETIME,
    open(session, { displayName, email }) {
      session.unset(REFUSED_EMAIL_SESSION_KEY)
      session.set(EDITOR_SESSION_KEY, { displayName, email } satisfies StoredEditor)
    },
    origin,
    async record(_context, { admission, at }) {
      await people.recordSignIn(admission.email, admission.displayName, at, {
        keepsKnownName: admission.standing === 'unverified',
      })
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
