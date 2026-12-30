import { redirect } from 'remix/response/redirect'
import {
  decideDomainSignIn,
  type DomainSignInError,
} from '@vednemesicnik/server-kit/sign-in/domain-decision.ts'
import type { FakeGoogle } from '@vednemesicnik/server-kit/sign-in/fake-google.server.ts'
import { createGoogleSignInController } from '@vednemesicnik/server-kit/sign-in/google-controller.server.ts'
import type { PeopleStore } from '@vednemesicnik/server-kit/sign-in/people.server.ts'

import { askOrganiser, type Organising } from '../../auth/organiser.server.ts'
import {
  type ChooseAccountCookie,
  SESSION_LIFETIME,
  type SignedInUntilCookie,
  type StoredUser,
  USER_SESSION_KEY,
} from '../../auth/session.server.ts'
import type { GoogleCredentials } from '../../environment.server.ts'
import { SHARED_FORM_PATH } from '../../meetings/links.ts'
import { routes } from '../../routes.ts'

export type GoogleSignIn = {
  chooseAccount: ChooseAccountCookie
  /** Schůzky's own OAuth client, or `null` outside production when none is configured. */
  credentials: GoogleCredentials | null
  /** Without the `@`. */
  domain: string
  /** The suite's and the fake app's Google; never set where the app runs for real. */
  fake?: FakeGoogle
  /** Keeps the name Google gave with whoever the meetings invite under the address. */
  nameInvited: (email: string, name: string) => Promise<void>
  organising: Organising
  origin: string
  people: PeopleStore
  signedInUntil: SignedInUntilCookie
}

/**
 * Google's sign-in on the kit's controller, against Schůzky's policy (`10a`): every account on the
 * domain may sign in. What follows is the user's row, a new session, and whether they may create
 * meetings, asked of the service now, so the first page that needs it already knows.
 */
export default function createGoogleController({
  chooseAccount,
  credentials,
  domain,
  fake,
  nameInvited,
  organising,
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
    async open(session, { displayName, email }) {
      session.set(USER_SESSION_KEY, { displayName, email } satisfies StoredUser)
      await askOrganiser(organising, email, { renew: true })
    },
    origin,
    async record(_context, { admission, at }) {
      await people.recordSignIn(admission.email, admission.displayName, at)
      await nameInvited(admission.email, admission.displayName)
    },
    refuse(_context, { reason }, redirectTo) {
      let error: DomainSignInError = reason
      /* An account off the domain, from the open link's form, goes back to the form, which says
         why (`17g`): the visitor still has the form's way to vote. */
      if (error === 'domain' && redirectTo !== undefined && SHARED_FORM_PATH.test(redirectTo)) {
        return redirect(`${redirectTo}?${new URLSearchParams({ error })}`, 303)
      }
      let params = new URLSearchParams({ error })
      if (redirectTo !== undefined) params.set('redirectTo', redirectTo)
      return redirect(`${routes.signIn.href()}?${params}`, 303)
    },
    signedInUntil,
    signInPath: routes.signIn.href(),
  })
}
