import { redirect } from 'remix/response/redirect'
import { decideDomainSignIn } from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createGoogleSignInController } from '@vednemesicnik/server-kit/sign-in/google-controller.server.ts'

import { type Groups, startAsking } from '../../auth/membership.server.ts'
import {
  type ChooseAccountCookie,
  PERSON_SESSION_KEY,
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  type StoredPerson,
} from '../../auth/session.server.ts'
import type { PeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'
import type { GoogleCredentials } from '../../environment.server.ts'
import { routes } from '../../routes.ts'

export type GoogleSignIn = {
  chooseAccount: ChooseAccountCookie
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

/**
 * Google's sign-in on the kit's controller, against Portál's policy (`10a`): every account on the
 * domain may sign in. What follows is the person's row, a new session, and the groups asked now
 * without waiting, so the first page finds the answers kept.
 */
export default function createGoogleController({
  chooseAccount,
  credentials,
  domain,
  fake,
  groups,
  origin,
  people,
  signedInUntil,
}: GoogleSignIn) {
  return createGoogleSignInController(routes.google, {
    chooseAccount,
    credentials,
    decide: (_context, profile) => decideDomainSignIn(profile, domain),
    domain,
    fake,
    home: routes.home.href(),
    lifetime: SESSION_LIFETIME,
    open(session, { displayName, email }) {
      session.set(PERSON_SESSION_KEY, { displayName, email } satisfies StoredPerson)
      startAsking(groups, email)
    },
    origin,
    async record(_context, { admission, at }) {
      await people.recordSignIn(admission.email, admission.displayName, at)
    },
    refuse(_context, { reason }, redirectTo) {
      let params = new URLSearchParams({ error: reason })
      if (redirectTo !== undefined) params.set('redirectTo', redirectTo)
      return redirect(`${routes.signIn.href()}?${params}`, 303)
    },
    signedInUntil,
    signInPath: routes.signIn.href(),
  })
}
