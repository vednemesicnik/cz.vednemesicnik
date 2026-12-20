import { redirect } from 'remix/response/redirect'
import { Session } from 'remix/session'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createGoogleSignInController } from '@vednemesicnik/server-kit/sign-in/google-controller.server.ts'

import { type AccessRule, signInStanding } from '../../../auth/access.server.ts'
import {
  type ChooseAccountCookie,
  PERSON_SESSION_KEY,
  REFUSED_EMAIL_SESSION_KEY,
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  type StoredPerson,
} from '../../../auth/session.server.ts'
import { decideSignIn, type SignInRefusal } from '../../../auth/sign-in.ts'
import type { PersonStore } from '../../../data/people.server.ts'
import { now } from '../../../domain/time.ts'
import type { GoogleCredentials } from '../../../environment.server.ts'
import { routes } from '../../../routes.ts'

export type GoogleSignIn = {
  access: AccessRule
  chooseAccount: ChooseAccountCookie
  /** Žádosti's own OAuth client, or `null` outside production when none is configured. */
  credentials: GoogleCredentials | null
  /** Without the `@`. */
  domain: string
  /** The suite's and the fake app's Google; never set where the app runs for real. */
  fake?: FakeGoogle
  origin: string
  people: PersonStore
  signedInUntil: SignedInUntilCookie
}

/**
 * Google's sign-in on the kit's controller, against Žádosti's policy (`20a`): an account on the
 * domain that is the administrator or decides a kind of request, asked of the membership script
 * past a kept "don't know" (a kept yes or no stands, as everywhere, for ten minutes). Whoever
 * signs in is recorded in `people`. An address refused as `not-admin` is kept in the session for the sign-in page's sentence until the next sign-in that
 * succeeds.
 */
export default function createGoogleController({
  access,
  chooseAccount,
  credentials,
  domain,
  fake,
  origin,
  people,
  signedInUntil,
}: GoogleSignIn) {
  return createGoogleSignInController(routes.admin.google, {
    chooseAccount,
    credentials,
    decide: (_context, profile) =>
      decideSignIn(profile, domain, async (email) =>
        signInStanding(await access.accessOf(email, { retry: true })),
      ),
    domain,
    fake,
    home: routes.admin.requests.index.href(),
    lifetime: SESSION_LIFETIME,
    open(session, { displayName, email }) {
      session.unset(REFUSED_EMAIL_SESSION_KEY)
      session.set(PERSON_SESSION_KEY, { displayName, email } satisfies StoredPerson)
    },
    origin,
    async record(_context, { admission, profile }) {
      await people.record(admission.email, profile.name, now())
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
